import "server-only";
import { randomUUID } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { ApiError } from "../http";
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
      if (Date.now() - ms(cur.queuedAt ?? cur.createdAt) > 36 * 3600_000) {
        tx.update(d.ref, { status: "EXPIRED", error: "Not posted within 36 hours (WhatsApp was not linked). Queue it again from Publishing.", updatedAt: FieldValue.serverTimestamp() });
        return null;
      }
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

const LINK = () => db().collection("secrets").doc("whatsapp-link"); // server-only (rules deny clients)
const STATUS = () => db().collection("integrationStatus").doc("whatsapp"); // readable by admins
const mask = (n: string) => `••••${n.slice(-4)}`;
const ms = (t: unknown) => (t as Timestamp | undefined)?.toMillis?.() ?? 0;

type HeartbeatInfo = { session: string; sessionStatus: string; me?: { id?: string; pushName?: string } | null; wahaVersion?: string; engine?: string };

/**
 * Records the relay's view of the WAHA session and hands it any pending work: a pairing-code request
 * (admin entered the secondary number in PURORA) or an unlink command. Writes are throttled so an idle
 * relay stays well inside Firestore's free quota; pollSeconds tells the relay how soon to call again.
 */
export async function heartbeat(relayId: string, info: HeartbeatInfo) {
  const working = info.sessionStatus === "WORKING";
  const number = info.me?.id?.split("@")[0] ?? null;
  const masked = number ? mask(number) : null;
  return db().runTransaction(async (tx) => {
    const [ls, ss] = await Promise.all([tx.get(LINK()), tx.get(STATUS())]);
    const l = ls.data() ?? {};
    const s = ss.data() ?? {};
    let pairing: { requestId: string; phoneNumber: string } | null = null;
    let command: "logout" | null = null;
    const patch: Record<string, unknown> = {};
    const pairingView = (state: string, extra: Record<string, unknown> = {}) => ({ requestId: l.requestId ?? null, phoneMasked: l.phoneNumber ? mask(l.phoneNumber) : null, requestedAt: l.requestedAt ?? null, code: null, error: null, state, ...extra });
    if (l.state === "REQUESTED") {
      if (working) {
        tx.set(LINK(), { state: "FAILED" }, { merge: true });
        patch.pairing = pairingView("FAILED", { error: "A number is already linked. Unlink it first, then request a new code." });
      } else {
        pairing = { requestId: l.requestId, phoneNumber: l.phoneNumber };
        tx.set(LINK(), { state: "DISPATCHED", dispatchedTo: relayId, dispatchedAt: FieldValue.serverTimestamp() }, { merge: true });
        patch.pairing = pairingView("WAITING_FOR_CODE");
      }
    } else if (working && (l.state === "DISPATCHED" || l.state === "CODE_READY")) {
      tx.set(LINK(), { state: "DONE" }, { merge: true });
      patch.pairing = pairingView("LINKED");
    }
    if (l.commandState === "REQUESTED") {
      command = l.command === "logout" ? "logout" : null;
      tx.set(LINK(), { commandState: "DISPATCHED" }, { merge: true });
    }
    const changed = s.sessionStatus !== info.sessionStatus || (s.connectedNumberMasked ?? null) !== masked || s.relayId !== relayId;
    if (changed || Object.keys(patch).length || Date.now() - ms(s.lastHeartbeatAt) > 120_000) {
      tx.set(STATUS(), {
        name: "whatsapp", lastResult: working ? "OK" : "ERROR", lastDetail: `Relay ${relayId}: session ${info.session} is ${info.sessionStatus}`,
        [working ? "lastSuccessAt" : "lastErrorAt"]: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
        relayId, session: info.session, sessionStatus: info.sessionStatus, connectedNumberMasked: masked, pushName: info.me?.pushName ?? null,
        wahaVersion: info.wahaVersion ?? null, engine: info.engine ?? null, lastHeartbeatAt: FieldValue.serverTimestamp(), ...patch,
      }, { merge: true });
    }
    const pairingActive = pairing !== null || (["DISPATCHED", "CODE_READY"].includes(l.state) && Date.now() - ms(l.requestedAt) < 10 * 60_000);
    return { pairing, command, pollSeconds: pairingActive ? 5 : working ? 60 : 20 };
  });
}

/** Admin asks for a pairing code for the secondary number. The relay picks it up on its next heartbeat. */
export async function requestPairing(rawPhone: string, uid: string) {
  let phoneNumber = rawPhone.replace(/\D/g, "").replace(/^0+/, "");
  if (phoneNumber.length === 10) phoneNumber = `91${phoneNumber}`; // Indian mobile without country code
  if (phoneNumber.length < 11 || phoneNumber.length > 15) throw new ApiError(422, "INVALID_PHONE", "Enter the WhatsApp number with country code, for example 91 98765 43210.");
  const requestId = randomUUID();
  await LINK().set({ requestId, phoneNumber, state: "REQUESTED", requestedBy: uid, requestedAt: FieldValue.serverTimestamp() }, { merge: true });
  await STATUS().set({ pairing: { requestId, state: "REQUESTED", code: null, error: null, phoneMasked: mask(phoneNumber), requestedAt: FieldValue.serverTimestamp() } }, { merge: true });
  return { requestId, state: "REQUESTED", phoneMasked: mask(phoneNumber) };
}

/** The relay reports the code WAHA issued (or why it could not). Stale request ids are ignored. */
export async function reportPairing(relayId: string, r: { requestId: string; code?: string; error?: string }) {
  await db().runTransaction(async (tx) => {
    const l = (await tx.get(LINK())).data();
    if (!l || l.requestId !== r.requestId) return;
    const state = r.code ? "CODE_READY" : "FAILED";
    tx.set(LINK(), { state, reportedBy: relayId, reportedAt: FieldValue.serverTimestamp() }, { merge: true });
    tx.set(STATUS(), { pairing: { requestId: r.requestId, state, code: r.code ?? null, error: r.error?.slice(0, 300) ?? null, phoneMasked: mask(l.phoneNumber), requestedAt: l.requestedAt ?? null, codeAt: FieldValue.serverTimestamp() } }, { merge: true });
  });
}

/** Logs the linked number out of WAHA (to switch numbers). Executed by the relay on its next heartbeat. */
export async function unlinkWhatsApp(uid: string) {
  await LINK().set({ command: "logout", commandState: "REQUESTED", commandBy: uid, commandAt: FieldValue.serverTimestamp(), state: "IDLE" }, { merge: true });
  await STATUS().set({ pairing: { state: "UNLINKING", code: null, error: null } }, { merge: true });
  return { state: "UNLINKING" };
}

export async function retryJob(jobId: string) {
  const ref = db().collection("socialPosts").doc(jobId);
  const cur = (await ref.get()).data();
  if (!cur || cur.platform !== "whatsapp_status" || !["FAILED", "EXPIRED"].includes(cur.status)) return false;
  await ref.update({ status: "QUEUED", attempts: 0, error: FieldValue.delete(), queuedAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  return true;
}
