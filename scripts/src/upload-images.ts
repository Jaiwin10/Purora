/**
 * Mirrors the committed product photos to Cloudinary (purora/products/<id>), then point the catalogue
 * at them with:  USE_CLOUDINARY_IMAGES=1 pnpm seed -- --catalog-only
 */
import "dotenv/config";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CATALOG } from "@purora/domain/catalog";

const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
if (!cloud || !key || !secret) {
  console.error("Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.");
  process.exit(1);
}
const dir = resolve(import.meta.dirname, "../../apps/command/public/products");
for (const p of CATALOG) {
  const file = resolve(dir, `${p.id}.jpg`);
  if (!existsSync(file)) { console.warn(`skip ${p.id} (no image yet)`); continue; }
  const params = { folder: "purora/products", overwrite: "true", public_id: p.id, timestamp: String(Math.floor(Date.now() / 1000)) };
  const signature = createHash("sha1").update(Object.keys(params).sort().map((k) => `${k}=${params[k as keyof typeof params]}`).join("&") + secret).digest("hex");
  const form = new FormData();
  form.append("file", new Blob([readFileSync(file)]), `${p.id}.jpg`);
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append("api_key", key);
  form.append("signature", signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/image/upload`, { method: "POST", body: form });
  console.log(res.ok ? `✓ ${p.id}` : `✗ ${p.id} HTTP ${res.status}`);
}
