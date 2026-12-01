import { z } from "zod";
import { body, ok, rawRoute, requireSecret } from "@/server/http";
import { env } from "@/server/env";
import { reportPairing } from "@/server/services/whatsapp";

const Input = z.object({
  requestId: z.string().uuid(),
  code: z.string().trim().min(4).max(20).optional(),
  error: z.string().max(500).optional(),
}).refine((v) => !!v.code !== !!v.error, "Send either code or error.");

/** The relay reports the pairing code WAHA issued for the secondary number. */
export const POST = rawRoute(async ({ req }) => {
  requireSecret(req, env.relaySecret);
  await reportPairing(req.headers.get("x-relay-id") ?? "relay", await body(req, Input));
  return ok({ recorded: true });
});
