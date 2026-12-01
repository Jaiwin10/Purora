import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/server/firebase-admin";
import { ok, route } from "@/server/http";
import { dispatchOutbox } from "@/server/outbox";

/** Re-queues FAILED notifications and dispatches everything pending. */
export const POST = route({ roles: ["admin"], rpm: 6 }, async () => {
  const failed = await adminDb().collection("outbox").where("status", "==", "FAILED").limit(50).get();
  await Promise.all(failed.docs.map((d) => d.ref.update({ status: "PENDING", attempts: 0, updatedAt: FieldValue.serverTimestamp() })));
  const results = await dispatchOutbox(undefined, 50);
  return ok({ requeued: failed.size, results });
});
