/**
 * One-time generator for the fictional catalogue's studio product photos (Gemini image model).
 * Output: apps/command/public/products/<id>.jpg — committed and served publicly by the Vercel
 * deployment; optionally mirrored to Cloudinary with `pnpm --filter @purora/scripts upload-images`.
 *
 *   GEMINI_API_KEY=... pnpm --filter @purora/scripts images            # generate missing images
 *   GEMINI_API_KEY=... pnpm --filter @purora/scripts images -- --force pur-ro-aster
 */
import "dotenv/config";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import sharp from "sharp";
import { CATALOG } from "@purora/domain/catalog";

const OUT = resolve(import.meta.dirname, "../../apps/command/public/products");
const MODEL = process.env.GEMINI_IMAGE_MODEL ?? "gemini-2.5-flash-image";
const KEY = process.env.GEMINI_API_KEY ?? "";
if (!KEY) {
  console.error("GEMINI_API_KEY is not set. See docs/SETUP.md → Gemini.");
  process.exit(1);
}
mkdirSync(OUT, { recursive: true });
const forceIdx = process.argv.indexOf("--force");
const force = forceIdx > -1 ? new Set(process.argv.slice(forceIdx + 1)) : new Set<string>();

async function generate(id: string, prompt: string) {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": KEY },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const json = (await res.json()) as any;
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${json?.error?.message ?? "unknown"}`);
      const part = json.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData?.data);
      if (!part) throw new Error(`no image in response (${json.candidates?.[0]?.finishReason ?? "?"})`);
      const jpg = await sharp(Buffer.from(part.inlineData.data, "base64")).resize(900, 900, { fit: "cover" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      writeFileSync(resolve(OUT, `${id}.jpg`), jpg);
      console.log(`✓ ${id} (${Math.round(jpg.length / 1024)} KB)`);
      return;
    } catch (e) {
      const msg = (e as Error).message;
      console.warn(`… ${id} attempt ${attempt}: ${msg}`);
      if (/HTTP 4(00|01|03)/.test(msg)) break;
      await new Promise((r) => setTimeout(r, (/429/.test(msg) ? 20000 : 5000) * attempt));
    }
  }
  console.error(`✗ ${id} failed`);
  process.exitCode = 1;
}

const todo = CATALOG.filter((p) => force.has(p.id) || !existsSync(resolve(OUT, `${p.id}.jpg`)));
console.log(`${todo.length} images to generate with ${MODEL}`);
for (const p of todo) {
  await generate(p.id, p.imagePrompt);
  await new Promise((r) => setTimeout(r, 6500)); // stay under ~10 requests/minute
}
