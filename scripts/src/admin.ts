import "dotenv/config";
import { readFileSync } from "node:fs";
import { cert, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/** Firebase Admin for scripts: emulator, FIREBASE_SERVICE_ACCOUNT_BASE64, or GOOGLE_APPLICATION_CREDENTIALS. */
export function initAdmin(): App {
  if (process.env.FIRESTORE_EMULATOR_HOST) return initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID ?? "demo-purora" });
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  const path = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (b64) {
    const sa = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
    return initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  if (path) {
    const sa = JSON.parse(readFileSync(path, "utf8"));
    return initializeApp({ credential: cert(sa), projectId: sa.project_id });
  }
  console.error("No Firebase credentials. Set FIREBASE_SERVICE_ACCOUNT_BASE64 or GOOGLE_APPLICATION_CREDENTIALS (see docs/SETUP.md), or run against the emulator.");
  process.exit(1);
}

export const services = (app: App) => {
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return { db, auth: getAuth(app) };
};
