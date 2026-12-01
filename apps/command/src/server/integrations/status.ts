import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "../firebase-admin";

export type IntegrationName =
  | "firebase-auth" | "firestore" | "fcm" | "gemini" | "gemini-image" | "cloudinary" | "razorpay"
  | "instagram" | "whatsapp" | "email" | "sms" | "scheduler";

/** Records the outcome of a real call so the Integration Status page reflects actual behaviour. */
export async function recordIntegration(name: IntegrationName, ok: boolean, detail: string, extra: Record<string, unknown> = {}) {
  try {
    await adminDb().collection("integrationStatus").doc(name).set(
      {
        name,
        lastResult: ok ? "OK" : "ERROR",
        lastDetail: detail.slice(0, 500),
        [ok ? "lastSuccessAt" : "lastErrorAt"]: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        ...extra,
      },
      { merge: true },
    );
  } catch (e) {
    console.error("[integration-status] failed to record", name, e);
  }
}
