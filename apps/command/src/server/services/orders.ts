import "server-only";
import { FieldValue, Timestamp, type DocumentReference, type Transaction } from "firebase-admin/firestore";
import {
  canTransitionOrder,
  creditApplicable,
  formatINR,
  ORDER_STATUS_LABEL,
  quote,
  STOCK_HOLDING,
  type CheckoutInput,
  type OrderStatus,
  type PricedProduct,
} from "@purora/domain";
import { adminDb } from "../firebase-admin";
import { env, configured } from "../env";
import { ApiError } from "../http";
import { enqueue } from "../outbox";
import { audit } from "../audit";
import type { Caller } from "../auth";
import { createRazorpayOrder, refundPayment } from "../integrations/razorpay";
import { onOrderDelivered } from "./referrals";

const db = () => adminDb();

function orderNumber(now = new Date()) {
  const yymm = `${String(now.getUTCFullYear()).slice(2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PUR-${yymm}-${rand}`;
}

function historyEntry(status: OrderStatus, by: string, note?: string) {
  return { status, at: Timestamp.now(), by, ...(note ? { note } : {}) };
}

/** Adjusts stock inside a transaction and records an inventory movement. Returns the new stock level. */
export function moveStock(
  tx: Transaction,
  productRef: DocumentReference,
  product: { stock: number; lowStockThreshold?: number; name: string },
  delta: number,
  reason: string,
  ref: { orderId?: string; serviceId?: string; actorUid: string; note?: string },
) {
  const next = product.stock + delta;
  if (next < 0) throw new ApiError(409, "OUT_OF_STOCK", `Not enough stock for ${product.name}`);
  tx.update(productRef, { stock: next, updatedAt: FieldValue.serverTimestamp() });
  tx.set(db().collection("inventoryMovements").doc(), {
    productId: productRef.id,
    productName: product.name,
    delta,
    before: product.stock,
    after: next,
    reason,
    ...ref,
    businessId: env.businessId,
    createdAt: FieldValue.serverTimestamp(),
  });
  const threshold = product.lowStockThreshold ?? 0;
  if (delta < 0 && product.stock > threshold && next <= threshold) {
    enqueue(tx, {
      event: "LOW_STOCK",
      entityId: `${productRef.id}_${Date.now()}`,
      to: "admins",
      title: `Low stock: ${product.name}`,
      body: `${next} left (threshold ${threshold}).`,
      data: { productId: productRef.id },
    });
  }
  return next;
}

export async function checkout(caller: Caller, input: CheckoutInput) {
  if (caller.unregistered) throw new ApiError(403, "PROFILE_INCOMPLETE", "Finish creating your account first.");
  if (caller.role !== "customer" && caller.role !== "dealer") throw new ApiError(403, "FORBIDDEN", "Only customers and dealers can place orders.");
  if (caller.role === "dealer" && caller.dealerStatus !== "APPROVED") throw new ApiError(403, "DEALER_NOT_APPROVED", "Your dealer account is awaiting approval.");
  if (input.paymentMethod === "RAZORPAY" && !configured.razorpay())
    throw new ApiError(503, "PAYMENTS_NOT_CONFIGURED", "Online payment isn't configured yet. Choose pay on delivery.");

  const mode = caller.role === "dealer" ? "wholesale" : "retail";
  const idemRef = db().collection("idempotency").doc(`checkout_${caller.uid}_${input.idempotencyKey}`);
  const orderRef = db().collection("orders").doc();
  const userRef = db().collection("users").doc(caller.uid);

  const { orderId, replay } = await db().runTransaction(async (tx) => {
    const idem = await tx.get(idemRef);
    if (idem.exists) return { orderId: idem.data()!.orderId as string, replay: true };

    const ids = [...new Set(input.lines.map((l) => l.productId))];
    const refs = ids.map((id) => db().collection("products").doc(id));
    const [userSnap, ...snaps] = await tx.getAll(userRef, ...refs);
    const products = new Map<string, PricedProduct & Record<string, any>>();
    snaps.forEach((s) => {
      const d = s.data();
      if (s.exists && d && d.businessId === env.businessId) products.set(s.id, { ...(d as any), id: s.id });
    });

    const q = quote(input.lines, products, mode, caller.dealerTier ?? "STANDARD");
    const user = userSnap!.data() ?? {};
    const availableCredit = mode === "retail" && input.useCredit ? (user.referralCredit ?? 0) : 0;
    const credit = creditApplicable(availableCredit, q.subtotal);
    const total = q.total - credit;

    for (const line of q.lines) {
      const p = products.get(line.productId)!;
      moveStock(tx, db().collection("products").doc(line.productId), p, -line.quantity, "SALE", { orderId: orderRef.id, actorUid: caller.uid });
    }
    if (credit > 0) {
      tx.update(userRef, { referralCredit: FieldValue.increment(-credit) });
      tx.set(db().collection("referralLedger").doc(), {
        userId: caller.uid, type: "REDEEMED", amount: -credit, orderId: orderRef.id, businessId: env.businessId, createdAt: FieldValue.serverTimestamp(),
      });
    }

    const status: OrderStatus = input.paymentMethod === "COD" ? "CONFIRMED" : "PENDING_PAYMENT";
    const number = orderNumber();
    tx.set(orderRef, {
      id: orderRef.id,
      number,
      businessId: env.businessId,
      userId: caller.uid,
      channel: mode,
      customer: { name: user.fullName ?? input.address.name, email: caller.email, phone: input.address.phone, businessName: user.dealer?.businessName ?? null },
      lines: q.lines.map((l) => {
        const p = products.get(l.productId)!;
        return { ...l, sku: p.sku, image: p.image, imageUrl: p.imageUrl ?? null, category: p.category };
      }),
      itemCount: q.lines.reduce((s, l) => s + l.quantity, 0),
      subtotal: q.subtotal,
      savings: q.savings,
      deliveryFee: q.deliveryFee,
      creditApplied: credit,
      total,
      currency: "INR",
      address: input.address,
      note: input.note ?? null,
      paymentMethod: input.paymentMethod,
      paymentStatus: input.paymentMethod === "COD" ? "PENDING_COLLECTION" : "CREATED",
      status,
      statusHistory: [historyEntry(status, "system", input.paymentMethod === "COD" ? "Pay on delivery" : "Awaiting online payment")],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(idemRef, { orderId: orderRef.id, uid: caller.uid, createdAt: FieldValue.serverTimestamp() });

    if (status === "CONFIRMED") notifyPlaced(tx, orderRef.id, number, total, caller.uid, mode);
    return { orderId: orderRef.id, replay: false };
  });

  const order = (await db().collection("orders").doc(orderId).get()).data()!;
  let razorpay = null;
  if (order.paymentMethod === "RAZORPAY" && order.status === "PENDING_PAYMENT") {
    let rzpOrderId: string | undefined = order.razorpayOrderId;
    if (!rzpOrderId) {
      try {
        const rzp = await createRazorpayOrder(order.total, order.number, { orderId, userId: caller.uid });
        rzpOrderId = rzp.id;
        await db().collection("orders").doc(orderId).update({ razorpayOrderId: rzp.id, razorpayKeyId: env.razorpay.keyId, updatedAt: FieldValue.serverTimestamp() });
        await db().collection("payments").doc(rzp.id).set({
          razorpayOrderId: rzp.id, orderId, userId: caller.uid, amount: order.total, currency: "INR", status: "CREATED",
          businessId: env.businessId, createdAt: FieldValue.serverTimestamp(),
        });
      } catch (e) {
        // Release the reservation so a failed gateway call never strands stock.
        await cancelOrder(orderId, { uid: "system", role: "system" }, "Payment gateway unavailable");
        throw new ApiError(502, "PAYMENT_GATEWAY_ERROR", "We couldn't reach the payment gateway. Nothing was charged — please try again.");
      }
    }
    razorpay = { keyId: env.razorpay.keyId, orderId: rzpOrderId, amount: order.total, currency: "INR" };
  }
  return { orderId, number: order.number, status: order.status, total: order.total, replay, razorpay };
}

function notifyPlaced(tx: Transaction, orderId: string, number: string, total: number, uid: string, mode: string) {
  enqueue(tx, {
    event: "ORDER_PLACED",
    entityId: orderId,
    to: uid,
    title: `Order ${number} placed`,
    body: `Thanks! We've received your order of ${formatINR(total)}. We'll keep you posted here.`,
    data: { orderId },
  });
  enqueue(tx, {
    event: "ORDER_PLACED",
    entityId: orderId,
    to: "admins",
    title: `New ${mode === "wholesale" ? "dealer " : ""}order ${number}`,
    body: `${formatINR(total)} — open PURORA Command to process it.`,
    data: { orderId },
    channels: ["push", "email"],
  });
}

/** Marks a Razorpay payment as captured. Idempotent per payment id; used by both verify and webhook. */
export async function markPaid(razorpayOrderId: string, paymentId: string, source: "checkout" | "webhook") {
  const payRef = db().collection("payments").doc(razorpayOrderId);
  return db().runTransaction(async (tx) => {
    const pay = await tx.get(payRef);
    if (!pay.exists) throw new ApiError(404, "PAYMENT_NOT_FOUND", "Unknown payment order.");
    const p = pay.data()!;
    const orderRef = db().collection("orders").doc(p.orderId);
    const order = (await tx.get(orderRef)).data();
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (p.status === "PAID") return { orderId: p.orderId, alreadyProcessed: true, status: order.status as OrderStatus };

    tx.update(payRef, { status: "PAID", paymentId, verifiedVia: source, paidAt: FieldValue.serverTimestamp() });
    if (order.status === "CANCELLED") {
      // Paid after the hold expired: keep the record and flag it for refund instead of silently confirming.
      tx.update(orderRef, { paymentStatus: "REFUND_PENDING", razorpayPaymentId: paymentId, updatedAt: FieldValue.serverTimestamp() });
      return { orderId: p.orderId, alreadyProcessed: false, status: "CANCELLED" as OrderStatus };
    }
    tx.update(orderRef, {
      status: "CONFIRMED",
      paymentStatus: "PAID",
      razorpayPaymentId: paymentId,
      statusHistory: FieldValue.arrayUnion(historyEntry("CONFIRMED", "system", `Payment ${paymentId} verified (${source})`)),
      updatedAt: FieldValue.serverTimestamp(),
    });
    notifyPlaced(tx, p.orderId, order.number, order.total, order.userId, order.channel);
    enqueue(tx, { event: "PAYMENT_SUCCESS", entityId: paymentId, to: order.userId, title: "Payment received", body: `${formatINR(order.total)} for order ${order.number}.`, data: { orderId: p.orderId } });
    return { orderId: p.orderId, alreadyProcessed: false, status: "CONFIRMED" as OrderStatus };
  });
}

export async function markPaymentFailed(razorpayOrderId: string, reason: string) {
  const payRef = db().collection("payments").doc(razorpayOrderId);
  await db().runTransaction(async (tx) => {
    const p = (await tx.get(payRef)).data();
    if (!p || p.status === "PAID") return;
    const orderRef = db().collection("orders").doc(p.orderId);
    const order = (await tx.get(orderRef)).data();
    tx.update(payRef, { status: "FAILED", failureReason: reason.slice(0, 200), updatedAt: FieldValue.serverTimestamp() });
    if (order && order.status === "PENDING_PAYMENT") {
      tx.update(orderRef, {
        status: "PAYMENT_FAILED",
        paymentStatus: "FAILED",
        statusHistory: FieldValue.arrayUnion(historyEntry("PAYMENT_FAILED", "system", reason.slice(0, 120))),
        updatedAt: FieldValue.serverTimestamp(),
      });
      enqueue(tx, { event: "PAYMENT_FAILED", entityId: `${p.orderId}_${Date.now()}`, to: order.userId, title: "Payment didn't go through", body: `You can retry payment for order ${order.number} from your orders.`, data: { orderId: p.orderId } });
    }
  });
}

type Actor = { uid: string; role: "admin" | "customer" | "system" };

export async function updateOrderStatus(orderId: string, to: OrderStatus, actor: Actor, note?: string, trackingNumber?: string) {
  const orderRef = db().collection("orders").doc(orderId);
  const result = await db().runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    const order = snap.data();
    if (!order || order.businessId !== env.businessId) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
    if (actor.role === "customer" && order.userId !== actor.uid) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
    const from = order.status as OrderStatus;
    if (from === to) return { order, changed: false };
    if (!canTransitionOrder(from, to, actor.role))
      throw new ApiError(409, "INVALID_TRANSITION", `An order that is "${ORDER_STATUS_LABEL[from]}" can't be moved to "${ORDER_STATUS_LABEL[to]}".`);

    const productSnaps = to === "CANCELLED" && STOCK_HOLDING.includes(from)
      ? await tx.getAll(...order.lines.map((l: any) => db().collection("products").doc(l.productId)))
      : [];

    const patch: Record<string, unknown> = {
      status: to,
      statusHistory: FieldValue.arrayUnion(historyEntry(to, actor.role === "system" ? "system" : `${actor.role}:${actor.uid}`, note)),
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (trackingNumber) patch.trackingNumber = trackingNumber;
    if (to === "DELIVERED") {
      patch.deliveredAt = FieldValue.serverTimestamp();
      if (order.paymentMethod === "COD") patch.paymentStatus = "COLLECTED";
    }
    if (to === "CANCELLED") {
      productSnaps.forEach((ps, i) => {
        const line = order.lines[i];
        if (ps.exists) moveStock(tx, ps.ref as DocumentReference, ps.data() as any, line.quantity, "ORDER_CANCELLED", { orderId, actorUid: actor.uid });
      });
      if (order.paymentStatus === "PAID") patch.paymentStatus = "REFUND_PENDING";
      if (order.creditApplied > 0) {
        tx.update(db().collection("users").doc(order.userId), { referralCredit: FieldValue.increment(order.creditApplied) });
        tx.set(db().collection("referralLedger").doc(), { userId: order.userId, type: "RESTORED", amount: order.creditApplied, orderId, businessId: env.businessId, createdAt: FieldValue.serverTimestamp() });
      }
    }
    tx.update(orderRef, patch);
    if (actor.role === "admin") audit({ actorUid: actor.uid, actorRole: "admin", action: "order.status", entity: "orders", entityId: orderId, before: { status: from }, after: { status: to }, note }, tx);

    const EVENT = { CONFIRMED: "ORDER_CONFIRMED", PROCESSING: "ORDER_PROCESSING", SHIPPED: "ORDER_SHIPPED", DELIVERED: "ORDER_DELIVERED", CANCELLED: "ORDER_CANCELLED" } as const;
    const BODY: Record<string, string> = {
      CONFIRMED: "Your order is confirmed.",
      PROCESSING: "We're packing your order.",
      SHIPPED: trackingNumber ? `It's on the way. Tracking: ${trackingNumber}.` : "It's on the way.",
      DELIVERED: "Delivered. Register your purifier in PURORA Care to track maintenance.",
      CANCELLED: order.paymentStatus === "PAID" ? "Your order was cancelled. A refund has been initiated." : "Your order was cancelled.",
    };
    const event = EVENT[to as keyof typeof EVENT];
    // Unpaid online orders expiring silently don't need a "cancelled" message.
    if (event && !(to === "CANCELLED" && from === "PENDING_PAYMENT" && actor.role === "system")) {
      enqueue(tx, { event, entityId: orderId, to: order.userId, title: `Order ${order.number}: ${ORDER_STATUS_LABEL[to]}`, body: BODY[to]!, data: { orderId, status: to } });
    }
    return { order: { ...order, ...patch, status: to }, changed: true };
  });

  if (result.changed && to === "DELIVERED") await onOrderDelivered(result.order.userId, orderId, result.order.total).catch((e) => console.error("[referral]", e));
  if (result.changed && to === "CANCELLED" && result.order.paymentStatus === "REFUND_PENDING" && result.order.razorpayPaymentId) {
    try {
      const refund = await refundPayment(result.order.razorpayPaymentId, result.order.total, { orderId });
      await orderRef.update({ paymentStatus: "REFUNDED", refundId: refund.id, updatedAt: FieldValue.serverTimestamp() });
    } catch (e) {
      await orderRef.update({ refundError: (e as Error).message.slice(0, 200) });
    }
  }
  return { orderId, status: to, changed: result.changed };
}

export const cancelOrder = (orderId: string, actor: Actor, note?: string) => updateOrderStatus(orderId, "CANCELLED", actor, note);

/** Releases stock held by online orders that were never paid. */
export async function sweepUnpaidOrders(maxAgeMinutes = 30) {
  const cutoff = Timestamp.fromMillis(Date.now() - maxAgeMinutes * 60_000);
  const snap = await db().collection("orders").where("businessId", "==", env.businessId).where("status", "in", ["PENDING_PAYMENT", "PAYMENT_FAILED"]).limit(100).get();
  let cancelled = 0;
  for (const d of snap.docs) {
    const created = d.data().createdAt as Timestamp | undefined;
    if (created && created.toMillis() < cutoff.toMillis()) {
      await cancelOrder(d.id, { uid: "system", role: "system" }, "Payment not completed in time").catch(() => undefined);
      cancelled++;
    }
  }
  return { checked: snap.size, cancelled };
}
