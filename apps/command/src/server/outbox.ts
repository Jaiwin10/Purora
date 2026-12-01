import "server-only";
import { FieldValue, Timestamp, type Transaction } from "firebase-admin/firestore";
import { EVENT_CHANNELS, dedupeKey, type Channel, type EventType } from "@purora/domain";
import { adminDb } from "./firebase-admin";
import { env } from "./env";
import { sendPush } from "./integrations/push";
import { sendEmail } from "./integrations/email";
import { sendSms } from "./integrations/sms";

/**
 * Transactional outbox. Business transactions write an outbox record in the same Firestore
 * transaction, so a notification can never be "lost" if the transaction commits, and a failing
 * email/SMS provider can never roll back an order. Delivery happens afterwards (immediately via
 * `after()`, with the daily cron and the admin "retry" button as backstops).
 */
export interface Notify {
  event: EventType;
  entityId: string;
  to: string; // uid or "admins"
  title: string;
  body: string;
  data?: Record<string, string>;
  channels?: Channel[];
}

export function enqueue(tx: Transaction, n: Notify): string {
  const id = dedupeKey(n.event, n.entityId, n.to);
  const channels = n.channels ?? EVENT_CHANNELS[n.event];
  const db = adminDb();
  tx.set(db.collection("outbox").doc(id), {
    event: n.event,
    entityId: n.entityId,
    to: n.to,
    title: n.title,
    body: n.body,
    data: { ...(n.data ?? {}), event: n.event },
    channels: Object.fromEntries(channels.map((c) => [c, "PENDING"])),
    status: "PENDING",
    attempts: 0,
    businessId: env.businessId,
    createdAt: FieldValue.serverTimestamp(),
  });
  // The in-app inbox entry is part of the same transaction, so it is always consistent.
  tx.set(db.collection("notifications").doc(id), {
    userId: n.to,
    event: n.event,
    title: n.title,
    body: n.body,
    data: n.data ?? {},
    read: false,
    businessId: env.businessId,
    createdAt: FieldValue.serverTimestamp(),
  });
  return id;
}

const MAX_ATTEMPTS = 5;

async function recipients(to: string) {
  const db = adminDb();
  if (to === "admins") {
    const admins = await db.collection("users").where("businessId", "==", env.businessId).where("role", "==", "admin").limit(20).get();
    return admins.docs.map((d) => ({ uid: d.id, email: d.data().email as string | undefined, phone: undefined as string | undefined, name: d.data().fullName as string }));
  }
  const u = (await db.collection("users").doc(to).get()).data();
  return u ? [{ uid: to, email: u.email as string | undefined, phone: u.phone as string | undefined, name: u.fullName as string }] : [];
}

async function deliver(channel: Channel, msg: FirebaseFirestore.DocumentData): Promise<"SENT" | "SKIPPED"> {
  const people = await recipients(msg.to);
  if (!people.length) return "SKIPPED";
  if (channel === "push") {
    let sent = 0;
    for (const p of people) sent += (await sendPush(p.uid, msg.title, msg.body, msg.data).catch((e) => (people.length === 1 ? Promise.reject(e) : { sent: 0 }))).sent;
    return sent > 0 ? "SENT" : "SKIPPED";
  }
  if (channel === "email") {
    const target = msg.to === "admins" ? (env.adminNotifyEmail ? { email: env.adminNotifyEmail } : null) : people[0]!.email ? { email: people[0]!.email!, name: people[0]!.name } : null;
    if (!target) return "SKIPPED";
    const r = await sendEmail(target, msg.title, msg.body);
    return r.sent ? "SENT" : "SKIPPED";
  }
  const phone = people[0]!.phone;
  if (!phone) return "SKIPPED";
  const r = await sendSms(phone, `PURORA: ${msg.title}. ${msg.body}`);
  return r.sent ? "SENT" : "SKIPPED";
}

/** Delivers pending outbox messages. Safe to run concurrently: each message is claimed with a lease. */
export async function dispatchOutbox(ids?: string[], limit = 25) {
  const db = adminDb();
  const col = db.collection("outbox");
  const docs = ids?.length
    ? await Promise.all(ids.map((id) => col.doc(id).get()))
    : (await col.where("status", "==", "PENDING").limit(limit).get()).docs;

  const results: Record<string, string> = {};
  for (const snap of docs) {
    if (!snap.exists) continue;
    const claimed = await db.runTransaction(async (tx) => {
      const cur = await tx.get(snap.ref);
      const d = cur.data();
      const leaseFree = !d?.leaseUntil || (d.leaseUntil as Timestamp).toMillis() < Date.now();
      if (!d || d.status !== "PENDING" || !leaseFree) return null;
      tx.update(snap.ref, { leaseUntil: Timestamp.fromMillis(Date.now() + 60_000) });
      return d;
    });
    if (!claimed) continue;

    const channels: Record<string, string> = { ...claimed.channels };
    const errors: Record<string, string> = {};
    for (const [ch, state] of Object.entries(channels)) {
      if (state === "SENT" || state === "SKIPPED") continue;
      try {
        channels[ch] = await deliver(ch as Channel, claimed);
      } catch (e) {
        channels[ch] = "FAILED";
        errors[ch] = (e as Error).message.slice(0, 300);
      }
    }
    const failed = Object.values(channels).some((s) => s === "FAILED");
    const attempts = (claimed.attempts ?? 0) + 1;
    const status = !failed ? "DONE" : attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING";
    // Failed channels go back to PENDING so the next attempt retries only those.
    const nextChannels = Object.fromEntries(Object.entries(channels).map(([k, v]) => [k, v === "FAILED" && status === "PENDING" ? "PENDING" : v]));
    await snap.ref.update({ channels: nextChannels, status, attempts, lastErrors: errors, leaseUntil: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    results[snap.id] = status;
  }
  return results;
}
