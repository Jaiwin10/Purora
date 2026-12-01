import { FieldValue } from "firebase-admin/firestore";
import { PushTokenSchema } from "@purora/domain";
import { adminDb } from "@/server/firebase-admin";
import { body, ok, route } from "@/server/http";

export const POST = route({ rpm: 20 }, async ({ req, caller }) => {
  const { token } = await body(req, PushTokenSchema);
  const ref = adminDb().collection("users").doc(caller.uid);
  await adminDb().runTransaction(async (tx) => {
    const tokens: string[] = (await tx.get(ref)).data()?.fcmTokens ?? [];
    const next = [...tokens.filter((t) => t !== token), token].slice(-5);
    tx.update(ref, { fcmTokens: next, pushUpdatedAt: FieldValue.serverTimestamp() });
  });
  return ok({ registered: true });
});

export const DELETE = route({}, async ({ req, caller }) => {
  const { token } = await body(req, PushTokenSchema);
  await adminDb().collection("users").doc(caller.uid).update({ fcmTokens: FieldValue.arrayRemove(token) });
  return ok({ removed: true });
});
