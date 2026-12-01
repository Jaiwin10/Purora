/// <reference types="node" />
import { existsSync } from "node:fs";
import type { ExpoConfig } from "expo/config";

/**
 * PURORA Android app. Firebase web config and the API URL come from EXPO_PUBLIC_* variables
 * (see .env.example). google-services.json enables native FCM push and is never committed.
 */
// EAS: upload google-services.json as a file environment variable named GOOGLE_SERVICES_JSON.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? (existsSync("./google-services.json") ? "./google-services.json" : undefined);

const config: ExpoConfig = {
  name: "PURORA",
  slug: "purora",
  scheme: "purora",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/brand/app-icon.png",
  userInterfaceStyle: "automatic",
  backgroundColor: "#101719",
  android: {
    package: "com.purora.app",
    versionCode: 1,
    adaptiveIcon: {
      foregroundImage: "./assets/brand/adaptive-foreground.png",
      backgroundImage: "./assets/brand/adaptive-background.png",
      backgroundColor: "#081A38",
    },
    ...(googleServicesFile ? { googleServicesFile } : {}),
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "POST_NOTIFICATIONS"],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    "expo-router",
    "expo-font",
    ["expo-splash-screen", { backgroundColor: "#101719", image: "./assets/brand/purora-tile-512.png", imageWidth: 160 }],
    ["expo-notifications", { color: "#82DED4", defaultChannel: "orders" }],
    ["expo-location", { locationWhenInUsePermission: "PURORA uses your location to fill in your delivery or service address." }],
    ["expo-image-picker", { photosPermission: "Attach a photo of the problem to your service request." }],
    ["expo-build-properties", { android: { usesCleartextTraffic: process.env.EXPO_PUBLIC_USE_EMULATORS === "1" } }],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
  owner: "jaiwin",
  extra: { eas: { projectId: "1407e92d-b7cc-4756-be7a-44e2061e4afd" } },
};

export default config;
