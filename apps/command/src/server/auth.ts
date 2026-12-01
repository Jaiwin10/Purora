import "server-only";
import type { NextRequest } from "next/server";
import type { DealerStatus, DealerTier, Role } from "@purora/domain";
import { adminAuth, adminDb } from "./firebase-admin";
import { env } from "./env";

export interface Caller {
  uid: string;
  email: string;
  role: Role;
  businessId: string;
  /** True when the user has a Firebase account but has not completed PURORA registration. */
  unregistered: boolean;
  dealerStatus?: DealerStatus;
  dealerTier?: DealerTier;
}

/** Verifies the Firebase ID token and loads role/tenant from the server-owned profile. */
export async function authenticate(req: NextRequest): Promise<Caller | null> {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(header.slice(7), true);
  } catch (e) {
    if (e instanceof Error && e.message === "FIREBASE_NOT_CONFIGURED") throw e;
    return null;
  }
  const snap = await adminDb().collection("users").doc(decoded.uid).get();
  const profile = snap.data();
  if (!profile) {
    return { uid: decoded.uid, email: decoded.email ?? "", role: "customer", businessId: env.businessId, unregistered: true };
  }
  if (profile.disabled) return null;
  return {
    uid: decoded.uid,
    email: decoded.email ?? profile.email ?? "",
    role: profile.role,
    businessId: profile.businessId,
    unregistered: false,
    dealerStatus: profile.dealer?.status,
    dealerTier: profile.dealer?.tier,
  };
}
