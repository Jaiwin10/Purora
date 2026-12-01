import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { canTransitionDealer, referralCodeFor, type DealerStatus, type DealerTier, type RegisterProfileInput } from "@purora/domain";
import { adminAuth, adminDb } from "../firebase-admin";
import { env } from "../env";
import { ApiError } from "../http";
import { enqueue } from "../outbox";
import { audit } from "../audit";
import { attributeReferral } from "./referrals";

/** Completes sign-up. Roles are assigned here, server-side; admin/technician can never be self-assigned. */
export async function registerProfile(uid: string, email: string, input: RegisterProfileInput) {
  const db = adminDb();
  const userRef = db.collection("users").doc(uid);
  if (input.role === "dealer" && !input.business) throw new ApiError(422, "VALIDATION_FAILED", "Business details are required for dealer accounts.");
  const code = referralCodeFor(uid);

  const created = await db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    if (snap.exists) return false;
    tx.set(userRef, {
      uid,
      email: email.toLowerCase(),
      fullName: input.fullName,
      phone: input.phone ?? null,
      role: input.role,
      businessId: env.businessId,
      referralCode: code,
      referralCredit: 0,
      referralCount: 0,
      addresses: [],
      favourites: [],
      fcmTokens: [],
      acceptedTermsAt: FieldValue.serverTimestamp(),
      ...(input.role === "dealer"
        ? { dealer: { status: "PENDING_APPROVAL", tier: "STANDARD", businessName: input.business!.businessName, gstin: input.business!.gstin || null, city: input.business!.city, appliedAt: FieldValue.serverTimestamp() } }
        : {}),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(db.collection("referralCodes").doc(code), { uid, businessId: env.businessId });
    if (input.role === "dealer") {
      enqueue(tx, {
        event: "DEALER_APPLIED", entityId: uid, to: "admins",
        title: `Dealer application: ${input.business!.businessName}`,
        body: `${input.fullName} (${input.business!.city}) applied for a dealer account. Review it in PURORA Command → Dealers.`,
        data: { uid },
      });
    }
    return true;
  });

  await adminAuth().setCustomUserClaims(uid, { role: (await userRef.get()).data()!.role, bid: env.businessId });
  let referral: { ok: boolean; reason?: string } | null = null;
  if (created && input.referralCode) referral = await attributeReferral(uid, email, input.role, input.referralCode);
  return { created, referral };
}

export async function decideDealer(adminUid: string, dealerUid: string, to: DealerStatus, tier?: DealerTier, reason?: string) {
  const db = adminDb();
  const ref = db.collection("users").doc(dealerUid);
  await db.runTransaction(async (tx) => {
    const u = (await tx.get(ref)).data();
    if (!u || u.role !== "dealer" || u.businessId !== env.businessId) throw new ApiError(404, "NOT_FOUND", "Dealer not found.");
    const from = u.dealer?.status as DealerStatus;
    if (from !== to && !canTransitionDealer(from, to)) throw new ApiError(409, "INVALID_TRANSITION", `Can't move a ${from} dealer to ${to}.`);
    tx.update(ref, {
      "dealer.status": to,
      ...(tier ? { "dealer.tier": tier } : {}),
      "dealer.decidedAt": FieldValue.serverTimestamp(),
      "dealer.decidedBy": adminUid,
      "dealer.reason": reason ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    });
    audit({ actorUid: adminUid, actorRole: "admin", action: "dealer.decision", entity: "users", entityId: dealerUid, before: { status: from, tier: u.dealer?.tier }, after: { status: to, tier: tier ?? u.dealer?.tier }, note: reason }, tx);
    const event = to === "APPROVED" ? "DEALER_APPROVED" : to === "REJECTED" ? "DEALER_REJECTED" : to === "SUSPENDED" ? "DEALER_SUSPENDED" : null;
    if (event && from !== to) {
      enqueue(tx, {
        event, entityId: `${dealerUid}_${Date.now()}`, to: dealerUid,
        title: to === "APPROVED" ? "Your PURORA dealer account is approved" : to === "REJECTED" ? "Update on your dealer application" : "Your dealer account is suspended",
        body: to === "APPROVED" ? `You can now order at wholesale prices${tier ? ` (${tier} tier)` : ""}. Open PURORA to start.` : reason ?? "Contact PURORA support for details.",
      });
    }
  });
  // Revoke refresh tokens on suspension so existing sessions lose wholesale access promptly.
  if (to === "SUSPENDED") await adminAuth().revokeRefreshTokens(dealerUid);
}

/** Technicians are created only by admins. */
export async function createTechnician(adminUid: string, input: { fullName: string; email: string; phone: string; password: string }) {
  const user = await adminAuth().createUser({ email: input.email, password: input.password, displayName: input.fullName });
  await adminAuth().setCustomUserClaims(user.uid, { role: "technician", bid: env.businessId });
  await adminDb().collection("users").doc(user.uid).set({
    uid: user.uid, email: input.email.toLowerCase(), fullName: input.fullName, phone: input.phone, role: "technician",
    businessId: env.businessId, fcmTokens: [], createdBy: adminUid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
  await audit({ actorUid: adminUid, actorRole: "admin", action: "technician.create", entity: "users", entityId: user.uid });
  return { uid: user.uid };
}
