import "server-only";
import { env, configured } from "../env";
import { recordIntegration } from "./status";

/**
 * SMS through TextBee, which relays messages through an Android phone running the TextBee app.
 * https://textbee.dev — POST /api/v1/gateway/devices/{deviceId}/send-sms with header x-api-key.
 */
export async function sendSms(phone: string, message: string) {
  if (!configured.textbee()) return { sent: false as const, reason: "NOT_CONFIGURED" };
  const to = phone.startsWith("+") ? phone : `+91${phone.replace(/^0/, "")}`;
  const res = await fetch(`https://api.textbee.dev/api/v1/gateway/devices/${env.textbee.deviceId}/send-sms`, {
    method: "POST",
    headers: { "x-api-key": env.textbee.apiKey!, "content-type": "application/json" },
    body: JSON.stringify({ recipients: [to], message: message.slice(0, 300) }),
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  await recordIntegration("sms", res.ok, res.ok ? "Queued on device" : `HTTP ${res.status} ${text.slice(0, 200)}`);
  if (!res.ok) throw new Error(`TextBee ${res.status}`);
  return { sent: true as const };
}
