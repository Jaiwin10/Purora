import { NextResponse, type NextRequest } from "next/server";

/**
 * CORS for the PURORA API. The Android app calls the API natively (no CORS needed); browsers are
 * allowed only from origins listed in CORS_ORIGINS (comma-separated), e.g. the Expo web preview.
 * Auth is by Bearer token, never cookies, so credentials are not enabled.
 */
const allowed = (process.env.CORS_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export function proxy(req: NextRequest) {
  const origin = req.headers.get("origin");
  const ok = origin && allowed.includes(origin);
  if (req.method === "OPTIONS") {
    return new NextResponse(null, {
      status: ok ? 204 : 403,
      headers: ok ? { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS", "access-control-allow-headers": "authorization,content-type", "access-control-max-age": "600", vary: "origin" } : {},
    });
  }
  const res = NextResponse.next();
  if (ok) {
    res.headers.set("access-control-allow-origin", origin);
    res.headers.set("vary", "origin");
  }
  return res;
}

export const config = { matcher: "/api/v1/:path*" };
