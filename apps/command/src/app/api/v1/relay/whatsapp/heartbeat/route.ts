import { z } from "zod";
import { body, ok, rawRoute, requireSecret } from "@/server/http";
import { env } from "@/server/env";
import { heartbeat } from "@/server/services/whatsapp";

const Input = z.object({
  session: z.string().max(60),
  sessionStatus: z.string().max(40),
  me: z.object({ id: z.string().optional(), pushName: z.string().optional() }).nullable().optional(),
  wahaVersion: z.string().max(40).optional(),
  engine: z.string().max(40).optional(),
});

export const POST = rawRoute(async ({ req }) => {
  requireSecret(req, env.relaySecret);
  return ok({ recorded: true, ...(await heartbeat(req.headers.get("x-relay-id") ?? "relay", await body(req, Input))) });
});
