import "server-only";
import sharp from "sharp";
import { env, configured } from "../env";
import { generateImage as geminiImage } from "./gemini";
import { recordIntegration } from "./status";

/**
 * Image provider abstraction. Used ONLY for creative backgrounds (and the one-time catalogue shots
 * via scripts/). Products, prices, text and the logo are never drawn by a model.
 *   IMAGE_PROVIDER=gemini      → Gemini image models (needs billing on most keys)
 *   IMAGE_PROVIDER=cloudflare  → Cloudflare Workers AI (FLUX.1 schnell; free daily allowance)
 */
export const imageProviderName = () => (env.imageProvider === "cloudflare" ? `Cloudflare Workers AI (${env.cloudflare.model})` : `Gemini (${env.gemini.imageModel})`);

async function cloudflareImage(prompt: string, aspect: "4:5" | "9:16" | "1:1"): Promise<Buffer> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${env.cloudflare.accountId}/ai/run/${env.cloudflare.model}`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${env.cloudflare.apiToken}`, "content-type": "application/json" },
      body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 6 }),
      signal: AbortSignal.timeout(90_000),
    });
    const json = (await res.json().catch(() => ({}))) as { success?: boolean; result?: { image?: string }; errors?: { message: string }[] };
    if (!res.ok || !json.result?.image) throw new Error(`Cloudflare AI ${res.status}: ${json.errors?.[0]?.message ?? "no image returned"}`);
    const raw = Buffer.from(json.result.image, "base64");
    // FLUX returns a square image; crop to the requested aspect (cover) — backgrounds only.
    const [w, h] = aspect === "4:5" ? [1080, 1350] : aspect === "9:16" ? [1080, 1920] : [1024, 1024];
    const out = await sharp(raw).resize(w, h, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
    await recordIntegration("gemini-image", true, `${imageProviderName()} OK`, { provider: "cloudflare" });
    return out;
  } catch (e) {
    await recordIntegration("gemini-image", false, (e as Error).message, { provider: "cloudflare" });
    throw e;
  }
}

export async function generateBackground(prompt: string, aspect: "4:5" | "9:16" | "1:1" = "4:5"): Promise<Buffer> {
  if (!configured.imageAi()) throw new Error("IMAGE_AI_NOT_CONFIGURED");
  return env.imageProvider === "cloudflare" ? cloudflareImage(prompt, aspect) : geminiImage(prompt, aspect);
}
