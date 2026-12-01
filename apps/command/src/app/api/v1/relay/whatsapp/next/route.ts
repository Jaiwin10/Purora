import { ok, rawRoute, requireSecret } from "@/server/http";
import { env } from "@/server/env";
import { claimNextJob } from "@/server/services/whatsapp";

/** Polled by the WAHA relay (infra/waha). Bearer WHATSAPP_RELAY_SECRET. */
export const GET = rawRoute(async ({ req }) => {
  requireSecret(req, env.relaySecret);
  return ok(await claimNextJob(req.headers.get("x-relay-id") ?? "relay"));
});
