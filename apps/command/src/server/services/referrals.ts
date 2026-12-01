import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { checkAttribution, formatINR, normalizeReferralCode, qualifies, type ReferralPolicy } from "@purora/domain";
import { adminDb } from "../firebase-admin";
import { env } from "../env";
import { enqueue } from "../outbox";

export const DEFAULT_POLICY: ReferralPolicy = { enabled: true, referrerRewardPaise: 0, minQualifyingOrderPaise: 100000, maxRewardsPerReferrer: 10 };

export async function getPolicy(): Promise<ReferralPolicy> {
  const d = (await adminDb().collection("settings").doc("referral").get()).data();
  return { ...DEFAULT_POLICY, ...(d ?? {}) } as ReferralPolicy;
}

/** Called during registration (inside the registration transaction's follow-up). */
export async function attributeReferral(refereeUid: string, refereeEmail: string, refereeRole: string, rawCode: string) {
  const code = normalizeReferralCode(rawCode);
  if (!code) return { ok: false as const, reason: "UNKNOWN_CODE" };
  const db = adminDb();
  const policy = await getPolicy();
  return db.runTransaction(async (tx) => {
    const codeSnap = await tx.get(db.collection("referralCodes").doc(code));
    const referrerUid = (codeSnap.data()?.uid as string | undefined) ?? null;
    const [existing, referrer] = await Promise.all([
      tx.get(db.collection("referrals").doc(refereeUid)),
      referrerUid ? tx.get(db.collection("users").doc(referrerUid)) : Promise.resolve(null),
    ]);
    const check = checkAttribution({
      policy, refereeUid, refereeRole, refereeAlreadyReferred: existing.exists, referrerUid,
      refereeEmail, referrerEmail: (referrer?.data()?.email as string | undefined) ?? null,
    });
    if (!check.ok) return check;
    tx.set(db.collection("referrals").doc(refereeUid), {
      referrerUid, refereeUid, code, status: "PENDING", refereeName: null,
      businessId: env.businessId, createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(db.collection("users").doc(refereeUid), { referredBy: referrerUid });
    tx.update(db.collection("users").doc(referrerUid!), { referralCount: FieldValue.increment(1) });
    return { ok: true as const };
  });
}

/** Qualifies a pending referral when the referee's first order is delivered, and issues the configured reward. */
export async function onOrderDelivered(refereeUid: string, orderId: string, orderTotal: number) {
  const db = adminDb();
  const policy = await getPolicy();
  await db.runTransaction(async (tx) => {
    const refRef = db.collection("referrals").doc(refereeUid);
    const r = (await tx.get(refRef)).data();
    if (!r || r.status !== "PENDING") return;
    const referrerRef = db.collection("users").doc(r.referrerUid);
    const referrer = (await tx.get(referrerRef)).data();
    if (!referrer) return;
    const earned = referrer.referralRewardsEarned ?? 0;
    if (!qualifies(policy, orderTotal, earned)) {
      tx.update(refRef, { lastCheckedOrderId: orderId, lastCheckNote: "Order below minimum or reward cap reached", updatedAt: FieldValue.serverTimestamp() });
      return;
    }
    const reward = policy.referrerRewardPaise;
    tx.update(refRef, { status: reward > 0 ? "REWARDED" : "QUALIFIED", qualifyingOrderId: orderId, reward, qualifiedAt: FieldValue.serverTimestamp() });
    if (reward > 0) {
      tx.update(referrerRef, { referralCredit: FieldValue.increment(reward), referralRewardsEarned: FieldValue.increment(1) });
      tx.set(db.collection("referralLedger").doc(), {
        userId: r.referrerUid, type: "EARNED", amount: reward, refereeUid, orderId, businessId: env.businessId, createdAt: FieldValue.serverTimestamp(),
      });
    }
    enqueue(tx, {
      event: "REFERRAL_QUALIFIED", entityId: refereeUid, to: r.referrerUid,
      title: "Your referral qualified",
      body: reward > 0 ? `${formatINR(reward)} store credit has been added to your account.` : "Thanks for spreading the word about PURORA.",
    });
  });
}
