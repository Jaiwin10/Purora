import { after } from "next/server";
import { OrderStatusUpdateSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { updateOrderStatus } from "@/server/services/orders";
import { dispatchOutbox } from "@/server/outbox";

export const PATCH = route<{ id: string }>({ roles: ["admin"], rpm: 60 }, async ({ req, caller, params }) => {
  const { status, note, trackingNumber } = await body(req, OrderStatusUpdateSchema);
  const r = await updateOrderStatus(params.id, status, { uid: caller.uid, role: "admin" }, note, trackingNumber);
  after(() => dispatchOutbox().catch((e) => console.error("[outbox]", e)));
  return ok(r);
});
