import { after } from "next/server";
import { CheckoutSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { checkout } from "@/server/services/orders";
import { dispatchOutbox } from "@/server/outbox";

/** Creates an order: server-side pricing, stock reservation in a transaction, idempotent on idempotencyKey. */
export const POST = route({ rpm: 12, roles: ["customer", "dealer"], approvedDealer: true }, async ({ req, caller }) => {
  const input = await body(req, CheckoutSchema);
  const result = await checkout(caller, input);
  after(() => dispatchOutbox().catch((e) => console.error("[outbox]", e)));
  return ok(result, result.replay ? 200 : 201);
});
