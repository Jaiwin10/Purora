import "server-only";
import { env, configured } from "../env";
import { recordIntegration } from "./status";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** Tries the configured model, then fallbacks, when a model is busy (503), retired (404) or out of quota (429). */
async function generateWithFallback(models: string[], body: unknown) {
  let last: Error | null = null;
  for (const m of [...new Set(models)]) {
    try {
      return { json: await generate(m, body), model: m };
    } catch (e) {
      last = e as Error;
      if (!/Gemini (404|429|503)/.test(last.message)) throw last;
    }
  }
  throw last ?? new Error("No Gemini model available");
}
const TEXT_FALLBACKS = ["gemini-flash-latest", "gemini-3.6-flash"];
const IMAGE_FALLBACKS = ["gemini-3.1-flash-image", "gemini-2.5-flash-image"];

async function generate(model: string, body: unknown) {
  if (!configured.gemini()) throw new Error("GEMINI_NOT_CONFIGURED");
  const res = await fetch(`${BASE}/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": env.gemini.apiKey! },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json?.error?.message ?? "request failed"}`);
  return json;
}

/** Structured JSON generation. The schema uses Gemini's OpenAPI-subset `responseSchema`. */
export async function generateJson<T>(prompt: string, responseSchema: Record<string, unknown>, temperature = 0.8): Promise<T> {
  try {
    const { json, model } = await generateWithFallback([env.gemini.textModel, ...TEXT_FALLBACKS], {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema, temperature },
    });
    const text: string = json.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
    const parsed = JSON.parse(text) as T;
    await recordIntegration("gemini", true, `${model} OK`);
    return parsed;
  } catch (e) {
    await recordIntegration("gemini", false, (e as Error).message);
    throw e;
  }
}

/** Image generation. Returns PNG/JPEG bytes. Used only for backgrounds — never for products or the logo. */
export async function generateImage(prompt: string, aspectRatio: "4:5" | "9:16" | "1:1" = "4:5"): Promise<Buffer> {
  try {
    const { json, model } = await generateWithFallback([env.gemini.imageModel, ...IMAGE_FALLBACKS], {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio } },
    });
    const part = json.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
    if (!part) throw new Error(`No image returned (${json.candidates?.[0]?.finishReason ?? "unknown"})`);
    await recordIntegration("gemini-image", true, `${model} OK`);
    return Buffer.from(part.inlineData.data, "base64");
  } catch (e) {
    await recordIntegration("gemini-image", false, (e as Error).message);
    throw e;
  }
}

export async function pingGemini() {
  const res = await fetch(`${BASE}/${env.gemini.textModel}`, { headers: { "x-goog-api-key": env.gemini.apiKey ?? "" }, signal: AbortSignal.timeout(15_000) });
  const ok = res.ok;
  await recordIntegration("gemini", ok, ok ? `${env.gemini.textModel} reachable` : `HTTP ${res.status}`);
  if (!ok) throw new Error(`Gemini HTTP ${res.status}`);
}
