import "server-only";
import type { IntegrationState } from "@purora/domain";
import { adminDb, adminAuth } from "../firebase-admin";
import { configured, env } from "../env";
import { pingGemini } from "./gemini";
import { pingCloudinary } from "./cloudinary";
import { pingRazorpay, isTestMode } from "./razorpay";
import { pingInstagram, instagramConnected } from "./instagram";
import { recordIntegration, type IntegrationName } from "./status";

export interface IntegrationView {
  name: IntegrationName | string;
  label: string;
  purpose: string;
  state: IntegrationState;
  detail: string;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  extra: Record<string, unknown>;
  testable: boolean;
  setup: string;
}

const DEFS: { name: IntegrationName; label: string; purpose: string; isConfigured: () => boolean | Promise<boolean>; setup: string; testable: boolean }[] = [
  { name: "firebase-auth", label: "Firebase Authentication", purpose: "Sign-in for customers, dealers, technicians and admins", isConfigured: configured.firebase, setup: "docs/SETUP.md#firebase", testable: true },
  { name: "firestore", label: "Cloud Firestore", purpose: "Database shared by the app, Command and the API", isConfigured: configured.firebase, setup: "docs/SETUP.md#firebase", testable: true },
  { name: "fcm", label: "Firebase Cloud Messaging", purpose: "Push notifications to the Android app", isConfigured: configured.firebase, setup: "docs/SETUP.md#push-notifications", testable: false },
  { name: "razorpay", label: "Razorpay", purpose: "Online payments (test mode)", isConfigured: configured.razorpay, setup: "docs/SETUP.md#razorpay", testable: true },
  { name: "gemini", label: "Gemini (text)", purpose: "Campaign copy, captions and hashtags", isConfigured: configured.gemini, setup: "docs/SETUP.md#gemini", testable: true },
  { name: "gemini-image", label: "Image AI (backgrounds)", purpose: "AI backgrounds for campaign creatives — Gemini or Cloudflare Workers AI (IMAGE_PROVIDER)", isConfigured: configured.imageAi, setup: "docs/SETUP.md#gemini", testable: false },
  { name: "cloudinary", label: "Cloudinary", purpose: "Public hosting for creatives and product media", isConfigured: configured.cloudinary, setup: "docs/SETUP.md#cloudinary", testable: true },
  { name: "instagram", label: "Instagram publishing", purpose: "Daily product post and Story — connect from PURORA or set env vars", isConfigured: instagramConnected, setup: "docs/SETUP.md#instagram", testable: true },
  { name: "whatsapp", label: "WhatsApp Status (one-tap share)", purpose: "Daily Status image prepared by PURORA; posted from the Android app in one tap (no server)", isConfigured: () => true, setup: "docs/WHATSAPP.md", testable: false },
  { name: "email", label: "Email (Brevo)", purpose: "Transactional email", isConfigured: configured.brevo, setup: "docs/SETUP.md#email-brevo", testable: false },
  { name: "sms", label: "SMS (TextBee)", purpose: "Order and service SMS through an Android gateway phone", isConfigured: configured.textbee, setup: "docs/SETUP.md#sms-textbee", testable: false },
  { name: "scheduler", label: "Daily scheduler (Vercel Cron)", purpose: "Runs the daily campaign, reminders and clean-up", isConfigured: configured.cron, setup: "docs/SETUP.md#vercel", testable: false },
];

const iso = (t: any) => (t?.toDate ? t.toDate().toISOString() : null);

export async function listIntegrations(): Promise<IntegrationView[]> {
  const snaps = await adminDb().collection("integrationStatus").get();
  const rec = new Map(snaps.docs.map((d) => [d.id, d.data()]));
  const isOn = await Promise.all(DEFS.map((d) => Promise.resolve(d.isConfigured()).catch(() => false)));
  return DEFS.map((d, i) => {
    const r = rec.get(d.name) ?? {};
    const configuredNow = isOn[i];
    let state: IntegrationState;
    if (!configuredNow) state = "NOT_CONFIGURED";
    else if (r.lastResult === "ERROR" && (!r.lastSuccessAt || r.lastErrorAt?.toMillis() > r.lastSuccessAt?.toMillis())) state = "FAILED";
    else if (r.lastResult === "OK") state = d.name === "razorpay" && isTestMode() ? "SANDBOX" : "VERIFIED";
    else state = d.name === "razorpay" && isTestMode() ? "SANDBOX" : "NOT_CONFIGURED";
    // Configured but never exercised: say so instead of claiming verification.
    const neverRun = configuredNow && !r.lastResult;
    const { name: _n, lastResult: _l, lastDetail, lastSuccessAt, lastErrorAt, updatedAt: _u, ...extra } = r;
    return {
      name: d.name, label: d.label, purpose: d.purpose, state, testable: d.testable, setup: d.setup,
      detail: neverRun ? "Configured — not yet exercised by a real call" : (lastDetail as string) ?? (configuredNow ? "" : "Credentials not set"),
      lastSuccessAt: iso(lastSuccessAt), lastErrorAt: iso(lastErrorAt),
      extra: JSON.parse(JSON.stringify(extra, (_k, v) => (v?.toDate ? v.toDate().toISOString() : v))),
    };
  });
}

export async function testIntegration(name: string) {
  switch (name) {
    case "firebase-auth":
      await adminAuth().listUsers(1);
      await recordIntegration("firebase-auth", true, "Admin SDK listed users");
      return;
    case "firestore":
      await adminDb().collection("settings").doc("store").get();
      await recordIntegration("firestore", true, `Read OK (${env.firebase.emulator ? "emulator" : "project"})`);
      return;
    case "razorpay": return void (await pingRazorpay());
    case "gemini": return pingGemini();
    case "cloudinary": return pingCloudinary();
    case "instagram": return void (await pingInstagram());
    default: throw new Error("This integration is verified by its real workflow, not a ping.");
  }
}
