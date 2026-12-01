import "server-only";
import { env, configured } from "../env";
import { recordIntegration } from "./status";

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
    headers: { authorization: `Bearer ${env.instagram.accessToken}`, ...(init.headers ?? {}) },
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
