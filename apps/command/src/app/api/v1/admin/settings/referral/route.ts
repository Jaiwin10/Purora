import { FieldValue } from "firebase-admin/firestore";
import { ReferralPolicySchema } from "@purora/domain";
import { adminDb } from "@/server/firebase-admin";
import { body, ok, route } from "@/server/http";
import { audit } from "@/server/audit";
import { getPolicy } from "@/server/services/referrals";

export const GET = route({ roles: ["admin"] }, async () => ok(await getPolicy()));

export const PUT = route({ roles: ["admin"], rpm: 10 }, async ({ req, caller }) => {
  const policy = await body(req, ReferralPolicySchema);
  const before = await getPolicy();
  await adminDb().collection("settings").doc("referral").set({ ...policy, updatedAt: FieldValue.serverTimestamp(), updatedBy: caller.uid });
  await audit({ actorUid: caller.uid, actorRole: "admin", action: "settings.referral", entity: "settings", entityId: "referral", before, after: policy });
  return ok(policy);
});
