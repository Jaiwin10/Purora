import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb, adminMessaging } from "../firebase-admin";
import { recordIntegration } from "./status";

/** Sends an FCM notification to every registered device of a user and prunes dead tokens. */
export async function sendPush(uid: string, title: string, body: string, data: Record<string, string> = {}) {
  const userRef = adminDb().collection("users").doc(uid);
  const user = (await userRef.get()).data();
  const tokens: string[] = user?.fcmTokens ?? [];
  if (!tokens.length) return { sent: 0, reason: "NO_DEVICES" };
  const res = await adminMessaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
    data,
    android: { priority: "high", notification: { channelId: "orders", color: "#82DED4" } },
  });
  const dead = res.responses
    .map((r, i) => (!r.success && /registration-token-not-registered|invalid-argument|invalid-registration-token/.test(r.error?.code ?? "") ? tokens[i] : null))
    .filter(Boolean) as string[];
  if (dead.length) await userRef.update({ fcmTokens: FieldValue.arrayRemove(...dead) });
  await recordIntegration("fcm", res.successCount > 0, `${res.successCount}/${tokens.length} delivered to FCM`);
  if (res.successCount === 0) throw new Error(res.responses[0]?.error?.message ?? "FCM send failed");
  return { sent: res.successCount };
}
