import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import * as Clipboard from "expo-clipboard";

/** One-tap sharing of PURORA creatives to WhatsApp Status and Instagram (Android). No server, no WAHA. */
type Native = { shareImage(contentUri: string, mimeType: string, packages: string[], text: string | null, extras: Record<string, string>): Promise<string> };
const native = Platform.OS === "android" ? requireOptionalNativeModule<Native>("PuroraShare") : null;

export const WHATSAPP_APPS = { whatsapp: "com.whatsapp", business: "com.whatsapp.w4b" } as const;
export type WhatsAppApp = keyof typeof WHATSAPP_APPS;
export const canShareNatively = !!native;

async function localCopy(url: string, name: string) {
  // Loaded lazily: only the Android share path needs the file system.
  const FileSystem = require("expo-file-system/legacy") as typeof import("expo-file-system/legacy");
  const dest = `${FileSystem.cacheDirectory}${name}`;
  const res = await FileSystem.downloadAsync(url, dest);
  if (res.status !== 200) throw new Error(`Couldn't download the image (HTTP ${res.status}).`);
  return FileSystem.getContentUriAsync(res.uri);
}

/** Opens WhatsApp (or WhatsApp Business) with the image addressed to "My status"; caption pre-filled and copied. */
export async function shareToWhatsAppStatus(imageUrl: string, caption: string, app: WhatsAppApp) {
  if (!native) throw new Error("Sharing to WhatsApp works in the Android app.");
  await Clipboard.setStringAsync(caption);
  const uri = await localCopy(imageUrl, `purora-status-${Date.now()}.jpg`);
  const order = app === "business" ? [WHATSAPP_APPS.business, WHATSAPP_APPS.whatsapp] : [WHATSAPP_APPS.whatsapp, WHATSAPP_APPS.business];
  return native.shareImage(uri, "image/jpeg", order, caption, { jid: "status@broadcast" });
}

/** Opens Instagram with the image (Instagram asks Feed / Story). Instagram ignores pre-filled text, so the caption is copied. */
export async function shareToInstagram(imageUrl: string, caption: string) {
  if (!native) throw new Error("Sharing to Instagram works in the Android app.");
  await Clipboard.setStringAsync(caption);
  const uri = await localCopy(imageUrl, `purora-instagram-${Date.now()}.jpg`);
  return native.shareImage(uri, "image/jpeg", ["com.instagram.android", "com.instagram.lite"], null, {});
}
