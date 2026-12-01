export const config = {
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:3000").replace(/\/$/, ""),
  firebase: {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "demo-key",
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "demo-purora",
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  },
  useEmulators: process.env.EXPO_PUBLIC_USE_EMULATORS === "1",
  emulatorHost: process.env.EXPO_PUBLIC_EMULATOR_HOST ?? "10.0.2.2",
  businessId: process.env.EXPO_PUBLIC_PURORA_BUSINESS_ID ?? "purora-demo",
};

/** Resolves a product image: Cloudinary URL when present, otherwise served by PURORA Command. */
export const productImageUri = (p: { image?: string; imageUrl?: string | null }) =>
  p.imageUrl ?? (p.image ? `${config.apiUrl}/${p.image}` : undefined);
