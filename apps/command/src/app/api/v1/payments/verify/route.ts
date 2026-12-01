import { after } from "next/server";
import { VerifyPaymentSchema } from "@purora/domain";
import { adminDb } from "@/server/firebase-admin";
import { ApiError, body, ok, route } from "@/server/http";
import { verifyCheckoutSignature } from "@/server/integrations/razorpay";
import { markPaid } from "@/server/services/orders";
import { dispatchOutbox } from "@/server/outbox";
import { audit } from "@/server/audit";

/** Verifies Razorpay's checkout signature server-side, then confirms the order (idempotent). */
export const POST = route({ rpm: 20 }, async ({ req, caller }) => {
  const input = await body(req, VerifyPaymentSchema);
  const order = (await adminDb().collection("orders").doc(input.orderId).get()).data();
  if (!order || order.userId !== caller.uid) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  if (order.razorpayOrderId !== input.razorpay_order_id) throw new ApiError(400, "ORDER_MISMATCH", "Payment does not belong to this order.");
  if (!verifyCheckoutSignature(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
    await audit({ actorUid: caller.uid, actorRole: caller.role, action: "payment.signature_invalid", entity: "orders", entityId: input.orderId });
    throw new ApiError(400, "INVALID_SIGNATURE", "We couldn't verify this payment. If money was debited, it will be refunded automatically by Razorpay.");
  }
  const result = await markPaid(input.razorpay_order_id, input.razorpay_payment_id, "checkout");
  after(() => dispatchOutbox().catch((e) => console.error("[outbox]", e)));
  return ok(result);
});
