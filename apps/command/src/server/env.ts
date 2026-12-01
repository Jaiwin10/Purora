import "server-only";

/** Centralised, typed access to server configuration. Nothing here is ever sent to the browser. */
const e = (k: string) => {
  const v = process.env[k];
  return v && v.trim() !== "" ? v.trim() : undefined;
};

export const env = {
  businessId: e("PURORA_BUSINESS_ID") ?? "purora-demo",
  publicWebUrl: (e("PUBLIC_WEB_URL") ?? (e("VERCEL_PROJECT_PRODUCTION_URL") ? `https://${e("VERCEL_PROJECT_PRODUCTION_URL")}` : "http://localhost:3000")).replace(/\/$/, ""),
  cronSecret: e("CRON_SECRET"),
  relaySecret: e("WHATSAPP_RELAY_SECRET"),

  firebase: {
    projectId: e("FIREBASE_PROJECT_ID") ?? e("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
    serviceAccountB64: e("FIREBASE_SERVICE_ACCOUNT_BASE64"),
    clientEmail: e("FIREBASE_CLIENT_EMAIL"),
    privateKey: e("FIREBASE_PRIVATE_KEY")?.replace(/\\n/g, "\n"),
    emulator: !!e("FIRESTORE_EMULATOR_HOST"),
  },
  razorpay: { keyId: e("RAZORPAY_KEY_ID"), keySecret: e("RAZORPAY_KEY_SECRET"), webhookSecret: e("RAZORPAY_WEBHOOK_SECRET") },
  gemini: {
    apiKey: e("GEMINI_API_KEY"),
    textModel: e("GEMINI_TEXT_MODEL") ?? "gemini-3.6-flash",
    imageModel: e("GEMINI_IMAGE_MODEL") ?? "gemini-2.5-flash-image",
  },
  imageProvider: (e("IMAGE_PROVIDER") ?? (e("CLOUDFLARE_ACCOUNT_ID") ? "cloudflare" : "gemini")) as "gemini" | "cloudflare",
  cloudflare: { accountId: e("CLOUDFLARE_ACCOUNT_ID"), apiToken: e("CLOUDFLARE_AI_TOKEN"), model: e("CLOUDFLARE_IMAGE_MODEL") ?? "@cf/black-forest-labs/flux-1-schnell" },
  cloudinary: { cloudName: e("CLOUDINARY_CLOUD_NAME"), apiKey: e("CLOUDINARY_API_KEY"), apiSecret: e("CLOUDINARY_API_SECRET") },
  instagram: { userId: e("INSTAGRAM_USER_ID"), accessToken: e("INSTAGRAM_ACCESS_TOKEN"), apiVersion: e("INSTAGRAM_API_VERSION") ?? "v24.0" },
  brevo: { apiKey: e("BREVO_API_KEY"), senderEmail: e("BREVO_SENDER_EMAIL"), senderName: e("BREVO_SENDER_NAME") ?? "PURORA" },
  textbee: { apiKey: e("TEXTBEE_API_KEY"), deviceId: e("TEXTBEE_DEVICE_ID") },
  adminNotifyEmail: e("ADMIN_NOTIFY_EMAIL"),
};

export const configured = {
  firebase: () => env.firebase.emulator || !!env.firebase.serviceAccountB64 || !!(env.firebase.clientEmail && env.firebase.privateKey),
  razorpay: () => !!(env.razorpay.keyId && env.razorpay.keySecret),
  gemini: () => !!env.gemini.apiKey,
  cloudflare: () => !!(env.cloudflare.accountId && env.cloudflare.apiToken),
  imageAi: () => (env.imageProvider === "cloudflare" ? !!(env.cloudflare.accountId && env.cloudflare.apiToken) : !!env.gemini.apiKey),
  cloudinary: () => !!(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret),
  instagram: () => !!(env.instagram.userId && env.instagram.accessToken),
  brevo: () => !!(env.brevo.apiKey && env.brevo.senderEmail),
  textbee: () => !!(env.textbee.apiKey && env.textbee.deviceId),
  whatsappRelay: () => !!env.relaySecret,
  cron: () => !!env.cronSecret,
};
