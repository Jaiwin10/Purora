"use client";
import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};

export const firebaseConfigured = !!(config.apiKey && config.projectId);
const app = getApps()[0] ?? initializeApp(firebaseConfigured ? config : { apiKey: "missing", projectId: "missing", appId: "missing" });
export const auth = getAuth(app);
export const db = getFirestore(app);

const g = globalThis as unknown as { __puroraEmu?: boolean };
if (process.env.NEXT_PUBLIC_USE_EMULATORS === "1" && !g.__puroraEmu && typeof window !== "undefined") {
  g.__puroraEmu = true;
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

export const BUSINESS_ID = process.env.NEXT_PUBLIC_PURORA_BUSINESS_ID ?? "purora-demo";
