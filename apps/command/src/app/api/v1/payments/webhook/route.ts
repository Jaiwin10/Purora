import { FieldValue } from "firebase-admin/firestore";
import { NextResponse } from "next/server";
import { adminDb } from "@/server/firebase-admin";
import { rawRoute } from "@/server/http";
import { verifyWebhookSignature } from "@/server/integrations/razorpay";
import { markPaid, markPaymentFailed } from "@/server/services/orders";
import { dispatchOutbox } from "@/server/outbox";

/** Razorpay webhook: backstop for payments whose app callback never arrived. Signature-verified and de-duplicated. */
export const POST = rawRoute(async ({ req }) => {
  const raw = await req.text();
  const sig = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, sig)) return NextResponse.json({ ok: false }, { status: 400 });
  const event = JSON.parse(raw);
  const eventId = req.headers.get("x-razorpay-event-id") ?? `${event.event}_${event.payload?.payment?.entity?.id}`;
  const ref = adminDb().collection("idempotency").doc(`rzp_evt_${eventId}`.replace(/[^A-Za-z0-9_-]/g, "_"));
  try {
    await ref.create({ event: event.event, receivedAt: FieldValue.serverTimestamp() });
  } catch {
    return NextResponse.json({ ok: true, duplicate: true });
  }
  const p = event.payload?.payment?.entity;
  if (p?.order_id) {
    if (event.event === "payment.captured" || event.event === "order.paid") await markPaid(p.order_id, p.id, "webhook").catch(() => undefined);
    if (event.event === "payment.failed") await markPaymentFailed(p.order_id, p.error_description ?? "Payment failed");
  }
  await dispatchOutbox().catch(() => undefined);
  return NextResponse.json({ ok: true });
});
