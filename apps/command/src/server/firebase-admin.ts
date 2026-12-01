import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { env, configured } from "./env";

let app: App | undefined;
let db: Firestore | undefined;

function getApp(): App {
  if (app) return app;
  if (getApps().length) return (app = getApps()[0]!);
  if (!configured.firebase()) throw new Error("FIREBASE_NOT_CONFIGURED");
  if (env.firebase.emulator) {
    app = initializeApp({ projectId: env.firebase.projectId ?? "demo-purora" });
  } else if (env.firebase.serviceAccountB64) {
    const sa = JSON.parse(Buffer.from(env.firebase.serviceAccountB64, "base64").toString("utf8"));
    app = initializeApp({ credential: cert(sa), projectId: sa.project_id });
  } else {
    app = initializeApp({
      credential: cert({ projectId: env.firebase.projectId!, clientEmail: env.firebase.clientEmail!, privateKey: env.firebase.privateKey! }),
      projectId: env.firebase.projectId,
    });
  }
  return app;
}

export function adminDb(): Firestore {
  if (db) return db;
  db = getFirestore(getApp());
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}
export const adminAuth = () => getAuth(getApp());
export const adminMessaging = () => getMessaging(getApp());
