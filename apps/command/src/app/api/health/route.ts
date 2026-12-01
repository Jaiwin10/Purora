import { NextResponse } from "next/server";
import { configured } from "@/server/env";

/** Public liveness probe. Reports only whether integrations are configured, never their values. */
export function GET() {
  return NextResponse.json({
    ok: true,
    service: "purora-command",
    configured: Object.fromEntries(Object.entries(configured).map(([k, f]) => [k, f()])),
    time: new Date().toISOString(),
  });
}
