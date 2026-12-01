import { z } from "zod";
import { body, ok, rawRoute, requireSecret } from "@/server/http";
import { env } from "@/server/env";
import { reportResult } from "@/server/services/whatsapp";
import { dispatchOutbox } from "@/server/outbox";

const Input = z.object({ jobId: z.string().min(1).max(200), ok: z.boolean(), wahaStatus: z.number().int().optional(), response: z.unknown().optional(), error: z.string().max(1000).optional() });

export const POST = rawRoute(async ({ req }) => {
  requireSecret(req, env.relaySecret);
  const { jobId, ...result } = await body(req, Input);
  await reportResult(jobId, req.headers.get("x-relay-id") ?? "relay", result);
  await dispatchOutbox().catch(() => undefined);
  return ok({ recorded: true });
});
