import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { PricingError } from "@purora/domain";
import { authenticate, type Caller } from "./auth";
import { rateLimit } from "./rate-limit";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

export const ok = (data: unknown, status = 200) => NextResponse.json({ ok: true, data }, { status });

function toResponse(err: unknown) {
  if (err instanceof ApiError)
    return NextResponse.json({ ok: false, error: { code: err.code, message: err.message, details: err.details } }, { status: err.status });
  if (err instanceof ZodError)
    return NextResponse.json(
      { ok: false, error: { code: "VALIDATION_FAILED", message: err.issues[0]?.message ?? "Invalid input", details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } },
      { status: 422 },
    );
  if (err instanceof PricingError)
    return NextResponse.json({ ok: false, error: { code: err.code, message: err.message, details: { productId: err.productId } } }, { status: 409 });
  if (err instanceof Error && err.message === "FIREBASE_NOT_CONFIGURED")
    return NextResponse.json({ ok: false, error: { code: "FIREBASE_NOT_CONFIGURED", message: "The server's Firebase credentials are not configured." } }, { status: 503 });
  console.error("[api] unhandled", err);
  return NextResponse.json({ ok: false, error: { code: "INTERNAL", message: "Something went wrong on our side. Please try again." } }, { status: 500 });
}

type Role = Caller["role"];
interface RouteOpts {
  roles?: Role[];
  /** Requests per minute per caller (uid or IP). */
  rpm?: number;
  /** Dealers must be APPROVED to call this route. */
  approvedDealer?: boolean;
}

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler with auth, role checks, rate limiting and uniform error responses. */
export function route<P = Record<string, string>>(
  opts: RouteOpts,
  handler: (args: { req: NextRequest; caller: Caller; params: P }) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      const caller = await authenticate(req);
      if (!caller) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in again.");
      if (opts.roles && !opts.roles.includes(caller.role)) throw new ApiError(403, "FORBIDDEN", "You don't have access to this action.");
      if (opts.approvedDealer && caller.role === "dealer" && caller.dealerStatus !== "APPROVED")
        throw new ApiError(403, "DEALER_NOT_APPROVED", "Your dealer account is awaiting approval.");
      if (!rateLimit(`${caller.uid}:${req.nextUrl.pathname}`, opts.rpm ?? 60)) throw new ApiError(429, "RATE_LIMITED", "Too many requests — please wait a moment.");
      return await handler({ req, caller, params: await ctx.params });
    } catch (err) {
      return toResponse(err);
    }
  };
}

/** Public or secret-protected handlers (webhooks, cron, relay) share the same error envelope. */
export function rawRoute<P = Record<string, string>>(handler: (args: { req: NextRequest; params: P }) => Promise<Response>) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      return await handler({ req, params: await ctx.params });
    } catch (err) {
      return toResponse(err);
    }
  };
}

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "BAD_JSON", "Request body must be JSON.");
  }
  return schema.parse(json);
}

export function requireSecret(req: NextRequest, secret: string | undefined) {
  if (!secret) throw new ApiError(503, "NOT_CONFIGURED", "This endpoint's secret is not configured.");
  const header = req.headers.get("authorization") ?? "";
  if (!timingSafeEqualStr(header, `Bearer ${secret}`)) throw new ApiError(401, "UNAUTHENTICATED", "Invalid secret.");
}

export function timingSafeEqualStr(a: string, b: string) {
  const ab = Buffer.from(a), bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
