import { after } from "next/server";
import { ServiceUpdateSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { updateService } from "@/server/services/care";
import { dispatchOutbox } from "@/server/outbox";

/** Admin assigns/cancels; the assigned technician starts/completes; the owner may cancel. */
export const PATCH = route<{ id: string }>({ rpm: 30 }, async ({ req, caller, params }) => {
  const r = await updateService(caller, params.id, await body(req, ServiceUpdateSchema));
  after(() => dispatchOutbox().catch(() => undefined));
  return ok(r);
});
