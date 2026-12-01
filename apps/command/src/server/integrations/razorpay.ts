import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, configured } from "../env";
import { recordIntegration } from "./status";

const API = "https://api.razorpay.com/v1";
const auth = () => "Basic " + Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString("base64");

export const isTestMode = () => env.razorpay.keyId?.startsWith("rzp_test_") ?? false;

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!configured.razorpay()) throw new Error("RAZORPAY_NOT_CONFIGURED");
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: auth(), "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) {
    await recordIntegration("razorpay", false, `HTTP ${res.status} ${json?.error?.description ?? ""}`);
    throw new Error(`Razorpay: ${json?.error?.description ?? res.status}`);
  }
  await recordIntegration("razorpay", true, `${init.method ?? "GET"} ${path.split("?")[0]} OK`, { mode: isTestMode() ? "test" : "live" });
  return json as T;
}

export interface RzpOrder { id: string; amount: number; currency: string; status: string; receipt: string }

export const createRazorpayOrder = (amountPaise: number, receipt: string, notes: Record<string, string>) =>
  call<RzpOrder>("/orders", { method: "POST", body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt, notes, payment_capture: 1 }) });

export const fetchPayment = (paymentId: string) =>
  call<{ id: string; order_id: string; amount: number; status: string; method: string }>(`/payments/${paymentId}`);

export const refundPayment = (paymentId: string, amountPaise: number, notes: Record<string, string>) =>
  call<{ id: string; status: string }>(`/payments/${paymentId}/refund`, { method: "POST", body: JSON.stringify({ amount: amountPaise, notes }) });

export const pingRazorpay = () => call<{ count: number }>("/orders?count=1");

function safeEq(a: string, b: string) {
  const ab = Buffer.from(a, "hex"), bb = Buffer.from(b, "hex");
  return ab.length === bb.length && ab.length > 0 && timingSafeEqual(ab, bb);
}

/** Checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string, secret = env.razorpay.keySecret ?? "") {
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEq(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string, secret = env.razorpay.webhookSecret ?? "") {
  if (!secret || !/^[a-f0-9]{64}$/.test(signature)) return false;
  return safeEq(createHmac("sha256", secret).update(rawBody).digest("hex"), signature);
}
