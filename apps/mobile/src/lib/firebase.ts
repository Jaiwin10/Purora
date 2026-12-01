import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { getApp, getApps, initializeApp } from "firebase/app";
import * as FirebaseAuth from "firebase/auth";
import { connectAuthEmulator, getAuth, initializeAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, initializeFirestore, getFirestore, type Firestore } from "firebase/firestore";
import { config } from "./config";

const app = getApps().length ? getApp() : initializeApp(config.firebase);

// getReactNativePersistence is exported by Firebase's React Native build of firebase/auth.
const rnPersistence = (FirebaseAuth as unknown as { getReactNativePersistence?: (s: typeof AsyncStorage) => FirebaseAuth.Persistence }).getReactNativePersistence;

function makeAuth(): Auth {
  if (Platform.OS === "web") return getAuth(app); // browser persistence (web preview only)
  try {
    return initializeAuth(app, rnPersistence ? { persistence: rnPersistence(AsyncStorage) } : undefined);
  } catch {
    return getAuth(app);
  }
}

function makeDb(): Firestore {
  try {
    // Long polling is more reliable than WebChannel streaming on Android networks.
    return initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  } catch {
    return getFirestore(app);
  }
}

export const auth = makeAuth();
export const db = makeDb();

const g = globalThis as unknown as { __puroraEmu?: boolean };
if (config.useEmulators && !g.__puroraEmu) {
  g.__puroraEmu = true;
  connectAuthEmulator(auth, `http://${config.emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, config.emulatorHost, 8080);
}
