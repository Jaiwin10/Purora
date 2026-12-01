import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { env } from "../env";
import { adminDb } from "../firebase-admin";
import { recordIntegration } from "./status";

/**
 * Instagram API with Instagram Login (graph.instagram.com). Credentials come from either
 *  - "Connect Instagram" in PURORA (an admin pastes a token; it is verified and stored server-side in
 *    secrets/instagram, which security rules deny to every client), or
 *  - INSTAGRAM_ACCESS_TOKEN + INSTAGRAM_USER_ID environment variables.
 * Publishing is two steps: create a media container (feed image or STORIES), wait for FINISHED, media_publish.
 * Long-lived tokens last 60 days; the daily job refreshes them every 20 days.
 * Docs: https://developers.facebook.com/docs/instagram-platform/content-publishing/
 */
const base = () => `https://graph.instagram.com/${env.instagram.apiVersion}`;
const TOKEN_DOC = () => adminDb().collection("secrets").doc("instagram");
type Creds = { token: string; userId: string; username?: string; source: "admin" | "env" };
let cached: { creds: Creds | null; at: number } | null = null;

export async function instagramCreds(): Promise<Creds | null> {
  if (cached && Date.now() - cached.at < 60_000) return cached.creds;
  const d = (await TOKEN_DOC().get()).data();
  let creds: Creds | null = null;
  if (d?.source === "admin" && d.accessToken && d.userId) {
    creds = { token: d.accessToken, userId: d.userId, username: d.username, source: "admin" };
  } else if (env.instagram.accessToken && env.instagram.userId) {
    const refreshed = d?.sourceTokenTail === env.instagram.accessToken.slice(-8) ? (d?.accessToken as string) : null;
    creds = { token: refreshed ?? env.instagram.accessToken, userId: env.instagram.userId, source: "env" };
  }
  cached = { creds, at: Date.now() };
  return creds;
}
export const instagramConnected = async () => !!(await instagramCreds());

async function ig<T>(path: string, init: RequestInit = {}, params: Record<string, string> = {}): Promise<T> {
  const c = await instagramCreds();
  if (!c) throw new Error("INSTAGRAM_NOT_CONFIGURED");
  const url = new URL(`${base()}${path.replace("{me}", c.userId)}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { ...init, headers: { authorization: `Bearer ${c.token}`, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(30_000) });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok || json.error) {
    const msg = json?.error?.message ?? `HTTP ${res.status}`;
    await recordIntegration("instagram", false, msg);
    throw new Error(`Instagram: ${msg}`);
  }
  return json as T;
}

/** kind "feed" posts an image with caption; kind "story" posts a 9:16 image to Stories (business accounts). */
export const createContainer = (imageUrl: string, caption: string, kind: "feed" | "story" = "feed") =>
  ig<{ id: string }>(`/{me}/media`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(kind === "story" ? { image_url: imageUrl, media_type: "STORIES" } : { image_url: imageUrl, caption }),
  });

export const containerStatus = (containerId: string) =>
  ig<{ status_code: "EXPIRED" | "ERROR" | "FINISHED" | "IN_PROGRESS" | "PUBLISHED"; status?: string }>(`/${containerId}`, {}, { fields: "status_code,status" });

export async function publishContainer(containerId: string) {
  const r = await ig<{ id: string }>(`/{me}/media_publish`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ creation_id: containerId }) });
  await recordIntegration("instagram", true, `Published media ${r.id}`);
  return r;
}

export const mediaDetails = (mediaId: string) =>
  ig<{ id: string; permalink?: string; timestamp?: string; like_count?: number; comments_count?: number }>(`/${mediaId}`, {}, { fields: "id,permalink,timestamp,like_count,comments_count" });

/** Lifetime insights for a published image. Metric availability varies by account and API version. */
export async function mediaInsights(mediaId: string) {
  const r = await ig<{ data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] }>(`/${mediaId}/insights`, {}, { metric: "reach,likes,comments,shares,saved" });
  return Object.fromEntries(r.data.map((m) => [m.name, m.total_value?.value ?? m.values?.[0]?.value ?? null]));
}

export async function pingInstagram() {
  const me = await ig<{ user_id?: string; id: string; username: string }>(`/me`, {}, { fields: "user_id,username" });
  await recordIntegration("instagram", true, `Connected as @${me.username}`, { account: me.username });
  return me;
}

/** Verifies a pasted access token with Instagram, then stores it server-side. The token never reaches a client. */
export async function connectInstagram(accessToken: string, adminUid: string) {
  const res = await fetch(`${base()}/me?fields=user_id,username,account_type`, { headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20_000) });
  const j = (await res.json().catch(() => ({}))) as { user_id?: string | number; id?: string; username?: string; account_type?: string; error?: { message?: string } };
  if (!res.ok || !j.username) throw new Error(j.error?.message ?? `Instagram rejected the token (HTTP ${res.status}).`);
  const userId = String(j.user_id ?? j.id);
  await TOKEN_DOC().set({
    source: "admin", accessToken, userId, username: j.username, accountType: j.account_type ?? null,
    connectedBy: adminUid, connectedAt: FieldValue.serverTimestamp(), refreshedAt: FieldValue.serverTimestamp(),
  });
  cached = null;
  await recordIntegration("instagram", true, `Connected as @${j.username}`, { account: j.username, accountType: j.account_type ?? null });
  return { username: j.username, accountType: j.account_type ?? null };
}

export async function disconnectInstagram() {
  await TOKEN_DOC().delete();
  cached = null;
  await recordIntegration("instagram", false, "Disconnected in PURORA", { account: null });
}

/** Refreshes the active long-lived token when it is older than 20 days. Safe to call daily. */
export async function refreshInstagramTokenIfDue() {
  const c = await instagramCreds();
  if (!c) return { refreshed: false, reason: "NOT_CONFIGURED" };
  const d = (await TOKEN_DOC().get()).data();
  const last = (d?.refreshedAt as Timestamp | undefined)?.toMillis() ?? 0;
  const tracked = c.source === "admin" || d?.sourceTokenTail === env.instagram.accessToken?.slice(-8);
  if (tracked && Date.now() - last < 20 * 86_400_000) return { refreshed: false, reason: "NOT_DUE" };
  const res = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(c.token)}`, { signal: AbortSignal.timeout(20_000) });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: { message?: string } };
  if (!res.ok || !json.access_token) {
    await recordIntegration("instagram", false, `Token refresh failed: ${json.error?.message ?? res.status}`);
    return { refreshed: false, reason: json.error?.message ?? `HTTP ${res.status}` };
  }
  if (c.source === "admin") await TOKEN_DOC().update({ accessToken: json.access_token, expiresInSeconds: json.expires_in ?? null, refreshedAt: FieldValue.serverTimestamp() });
  else await TOKEN_DOC().set({ source: "env", accessToken: json.access_token, expiresInSeconds: json.expires_in ?? null, sourceTokenTail: env.instagram.accessToken?.slice(-8), refreshedAt: FieldValue.serverTimestamp() });
  cached = null;
  return { refreshed: true };
}
