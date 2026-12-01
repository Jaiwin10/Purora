import { FieldValue } from "firebase-admin/firestore";
import { z } from "zod";
import { AddressSchema } from "@purora/domain";
import { adminDb } from "@/server/firebase-admin";
import { ApiError, body, ok, route } from "@/server/http";
import { getPolicy } from "@/server/services/referrals";

export const GET = route({}, async ({ caller }) => {
  if (caller.unregistered) throw new ApiError(404, "PROFILE_INCOMPLETE", "Finish creating your account.");
  const [user, policy] = await Promise.all([adminDb().collection("users").doc(caller.uid).get(), getPolicy()]);
  const u = user.data()!;
  delete u.fcmTokens;
  return ok({ profile: u, referralPolicy: policy });
});

const Patch = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/).optional(),
  addresses: z.array(AddressSchema).max(5).optional(),
});

export const PATCH = route({ rpm: 30 }, async ({ req, caller }) => {
  const input = await body(req, Patch);
  await adminDb().collection("users").doc(caller.uid).update({ ...input, updatedAt: FieldValue.serverTimestamp() });
  return ok({ updated: Object.keys(input) });
});
