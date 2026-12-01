import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { api } from "./api";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/**
 * Registers this device's native FCM token with the PURORA API. Requires a development/preview
 * build with google-services.json; in Expo Go or without Firebase config this resolves to a reason.
 */
export async function registerForPush(): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("orders", { name: "Orders & service", importance: Notifications.AndroidImportance.HIGH, lightColor: "#82DED4" });
    }
    const perm = await Notifications.getPermissionsAsync();
    const status = perm.granted ? "granted" : (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return { ok: false, reason: "Notifications are turned off for PURORA." };
    const token = await Notifications.getDevicePushTokenAsync();
    await api("/api/v1/me/push-token", { body: { token: String(token.data), platform: Platform.OS === "android" ? "android" : "ios" } });
    return { ok: true };
  } catch (e: any) {
    return { ok: false, reason: e?.message ?? "Push registration failed" };
  }
}

/** Opens the related screen when a notification is tapped. */
export function listenForNotificationTaps() {
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const data = r.notification.request.content.data as Record<string, string>;
    if (data?.orderId) router.push({ pathname: "/orders/[id]", params: { id: data.orderId } });
    else if (data?.serviceId) router.push({ pathname: "/service/[id]", params: { id: data.serviceId } });
  });
  return () => sub.remove();
}
