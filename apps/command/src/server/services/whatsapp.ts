import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../firebase-admin";
import { env } from "../env";
import { enqueue } from "../outbox";
import { recordIntegration } from "../integrations/status";

/**
 * WhatsApp Status publishing runs through a relay that lives next to WAHA (see infra/waha).
 * WAHA is never exposed to the internet: the relay pulls queued jobs from this API, calls WAHA's
 * POST /api/{session}/status/image locally, and reports WAHA's actual response back here.
 */
const db = () => adminDb();

export async function claimNextJob(relayId: string) {
  const q = await db().collection("socialPosts").where("businessId", "==", env.businessId).where("platform", "==", "whatsapp_status").where("status", "in", ["QUEUED", "CLAIMED"]).limit(5).get();
  for (const d of q.docs) {
    const claimed = await db().runTransaction(async (tx) => {
      const cur = (await tx.get(d.ref)).data();
      if (!cur) return null;
      const expired = cur.status === "CLAIMED" && ((cur.claimUntil as Timestamp | undefined)?.toMillis() ?? 0) < Date.now();
      if (cur.status !== "QUEUED" && !expired) return null;
      tx.update(d.ref, { status: "CLAIMED", claimedBy: relayId, claimUntil: Timestamp.fromMillis(Date.now() + 5 * 60_000), attempts: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() });
      return { jobId: d.id, imageUrl: cur.assetUrl as string, caption: cur.caption as string, attempt: (cur.attempts ?? 0) + 1 };
    });
    if (claimed) return claimed;
  }
  return null;
}

export async function reportResult(jobId: string, relayId: string, result: { ok: boolean; wahaStatus?: number; response?: unknown; error?: string }) {
  const ref = db().collection("socialPosts").doc(jobId);
  await db().runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data();
    if (!cur || cur.platform !== "whatsapp_status") throw new Error("Unknown job");
    if (cur.status === "PUBLISHED") return; // idempotent
    const attempts = cur.attempts ?? 1;
    const status = result.ok ? "PUBLISHED" : attempts >= 3 ? "FAILED" : "QUEUED";
    tx.update(ref, {
      status,
      relayId,
      wahaHttpStatus: result.wahaStatus ?? null,
      wahaResponse: result.response ? JSON.stringify(result.response).slice(0, 1500) : null,
      error: result.ok ? FieldValue.delete() : (result.error ?? "Unknown error").slice(0, 400),
      ...(result.ok ? { publishedAt: FieldValue.serverTimestamp() } : {}),
      claimUntil: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (status === "PUBLISHED" || status === "FAILED") {
      enqueue(tx, {
        event: status === "PUBLISHED" ? "WHATSAPP_STATUS_PUBLISHED" : "WHATSAPP_STATUS_FAILED",
        entityId: jobId, to: "admins",
        title: status === "PUBLISHED" ? "WhatsApp Status posted" : "WhatsApp Status failed",
        body: status === "PUBLISHED" ? `${cur.productName} is on the secondary number's Status.` : (result.error ?? "See Publishing history."),
        channels: ["push"],
      });
    }
  });
  await recordIntegration("whatsapp", result.ok, result.ok ? "Status published via WAHA" : `Status failed: ${result.error ?? result.wahaStatus}`);
}

export async function heartbeat(relayId: string, info: { session: string; sessionStatus: string; me?: { id?: string; pushName?: string } | null; wahaVersion?: string; engine?: string }) {
  const working = info.sessionStatus === "WORKING";
  // Only the number's last 4 digits are stored, so the dashboard can show *which* number is linked.
  const number = info.me?.id?.split("@")[0] ?? null;
  await recordIntegration("whatsapp", working, `Relay ${relayId}: session ${info.session} is ${info.sessionStatus}`, {
    relayId, session: info.session, sessionStatus: info.sessionStatus, connectedNumberMasked: number ? `••••${number.slice(-4)}` : null,
    pushName: info.me?.pushName ?? null, wahaVersion: info.wahaVersion ?? null, engine: info.engine ?? null, lastHeartbeatAt: FieldValue.serverTimestamp(),
  });
}

export async function retryJob(jobId: string) {
  const ref = db().collection("socialPosts").doc(jobId);
  const cur = (await ref.get()).data();
  if (!cur || cur.platform !== "whatsapp_status" || cur.status !== "FAILED") return false;
  await ref.update({ status: "QUEUED", attempts: 0, error: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
  return true;
}
