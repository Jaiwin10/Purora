import { after } from "next/server";
import { ok, route } from "@/server/http";
import { cancelOrder } from "@/server/services/orders";
import { dispatchOutbox } from "@/server/outbox";

/** Customers may cancel their own orders before they are packed (enforced by the state machine). */
export const POST = route<{ id: string }>({ rpm: 10, roles: ["customer", "dealer"] }, async ({ caller, params }) => {
  const r = await cancelOrder(params.id, { uid: caller.uid, role: "customer" }, "Cancelled by customer");
  after(() => dispatchOutbox().catch(() => undefined));
  return ok(r);
});
