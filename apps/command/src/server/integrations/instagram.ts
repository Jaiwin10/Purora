import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { env, configured } from "../env";
import { adminDb } from "../firebase-admin";
import { recordIntegration } from "./status";

/**
 * Long-lived Instagram tokens last 60 days. The env token bootstraps; the daily job refreshes it
 * and keeps the newest token in a server-only Firestore document (rules deny all client access).
 */
const TOKEN_DOC = () => adminDb().collection("secrets").doc("instagram");
let cachedToken: { value: string; at: number } | null = null;

async function token(): Promise<string> {
  if (cachedToken && Date.now() - cachedToken.at < 10 * 60_000) return cachedToken.value;
  const d = (await TOKEN_DOC().get()).data();
  const value = d?.accessToken && d?.sourceTokenTail === env.instagram.accessToken?.slice(-8) ? (d.accessToken as string) : env.instagram.accessToken!;
  cachedToken = { value, at: Date.now() };
  return value;
}

/** Refreshes the long-lived token when it is older than 20 days. Safe to call daily. */
export async function refreshInstagramTokenIfDue() {
  if (!configured.instagram()) return { refreshed: false, reason: "NOT_CONFIGURED" };
  const d = (await TOKEN_DOC().get()).data();
  const last = (d?.refreshedAt as Timestamp | undefined)?.toMillis() ?? 0;
  if (d?.sourceTokenTail === env.instagram.accessToken?.slice(-8) && Date.now() - last < 20 * 86_400_000) return { refreshed: false, reason: "NOT_DUE" };
  const res = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(await token())}`, { signal: AbortSignal.timeout(20_000) });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: { message?: string } };
  if (!res.ok || !json.access_token) {
    await recordIntegration("instagram", false, `Token refresh failed: ${json.error?.message ?? res.status}`);
    return { refreshed: false, reason: json.error?.message ?? `HTTP ${res.status}` };
  }
  await TOKEN_DOC().set({ accessToken: json.access_token, expiresInSeconds: json.expires_in ?? null, sourceTokenTail: env.instagram.accessToken?.slice(-8), refreshedAt: FieldValue.serverTimestamp() });
  cachedToken = null;
  return { refreshed: true };
}

/**
 * Instagram API with Instagram Login (graph.instagram.com).
 * Publishing is two steps: create a media container, wait until it is FINISHED, then media_publish.
 * Docs: https://developers.facebook.com/docs/instagram-platform/content-publishing/
 */
const base = () => `https://graph.instagram.com/${env.instagram.apiVersion}`;

async function ig<T>(path: string, init: RequestInit = {}, params: Record<string, string> = {}): Promise<T> {
  if (!configured.instagram()) throw new Error("INSTAGRAM_NOT_CONFIGURED");
  const url = new URL(`${base()}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, {
    ...init,
    headers: { authorization: `Bearer ${await token()}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || json.error) {
    const msg = json?.error?.message ?? `HTTP ${res.status}`;
    await recordIntegration("instagram", false, msg);
    throw new Error(`Instagram: ${msg}`);
  }
  return json as T;
}

export async function createContainer(imageUrl: string, caption: string) {
  return ig<{ id: string }>(`/${env.instagram.userId}/media`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ image_url: imageUrl, caption }),
  });
}

export async function containerStatus(containerId: string) {
  return ig<{ status_code: "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED"; status?: string }>(`/${containerId}`, {}, { fields: "status_code,status" });
}

export async function publishContainer(containerId: string) {
  const r = await ig<{ id: string }>(`/${env.instagram.userId}/media_publish`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ creation_id: containerId }),
  });
  await recordIntegration("instagram", true, `Published media ${r.id}`);
  return r;
}

export async function mediaDetails(mediaId: string) {
  return ig<{ id: string; permalink?: string; timestamp?: string; like_count?: number; comments_count?: number }>(`/${mediaId}`, {}, { fields: "id,permalink,timestamp,like_count,comments_count" });
}

/** Lifetime insights for a published image. Metric availability varies by account and API version. */
export async function mediaInsights(mediaId: string) {
  const r = await ig<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(`/${mediaId}/insights`, {}, { metric: "reach,likes,comments,shares,saved" });
  return Object.fromEntries(r.data.map((m) => [m.name, m.total_value?.value ?? m.values?.[0]?.value ?? null]));
}

export async function pingInstagram() {
  const me = await ig<{ id: string; username: string }>(`/me`, {}, { fields: "id,username" });
  await recordIntegration("instagram", true, `Connected as @${me.username}`, { account: me.username });
  return me;
}
