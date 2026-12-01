import "server-only";
import { createHash } from "node:crypto";
import { env, configured } from "../env";
import { recordIntegration } from "./status";

/** Signed upload through Cloudinary's REST API. https://cloudinary.com/documentation/upload_images#authenticated_requests */
export async function uploadImage(bytes: Buffer, opts: { folder: string; publicId: string; overwrite?: boolean }) {
  if (!configured.cloudinary()) throw new Error("CLOUDINARY_NOT_CONFIGURED");
  const timestamp = Math.floor(Date.now() / 1000);
  const params: Record<string, string> = { folder: opts.folder, public_id: opts.publicId, overwrite: String(opts.overwrite ?? true), timestamp: String(timestamp) };
  const toSign = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&");
  const signature = createHash("sha1").update(toSign + env.cloudinary.apiSecret).digest("hex");
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)]), `${opts.publicId}.jpg`);
  for (const [k, v] of Object.entries(params)) form.append(k, v);
  form.append("api_key", env.cloudinary.apiKey!);
  form.append("signature", signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/image/upload`, { method: "POST", body: form, signal: AbortSignal.timeout(60_000) });
  const json = (await res.json().catch(() => ({}))) as any;
  await recordIntegration("cloudinary", res.ok, res.ok ? `Uploaded ${json.public_id}` : `HTTP ${res.status} ${json?.error?.message ?? ""}`);
  if (!res.ok) throw new Error(`Cloudinary ${res.status}: ${json?.error?.message ?? "upload failed"}`);
  return { url: json.secure_url as string, publicId: json.public_id as string, width: json.width as number, height: json.height as number };
}

export async function pingCloudinary() {
  const res = await fetch(`https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/resources/image?max_results=1`, {
    headers: { authorization: "Basic " + Buffer.from(`${env.cloudinary.apiKey}:${env.cloudinary.apiSecret}`).toString("base64") },
    signal: AbortSignal.timeout(15_000),
  });
  await recordIntegration("cloudinary", res.ok, res.ok ? "Admin API reachable" : `HTTP ${res.status}`);
  if (!res.ok) throw new Error(`Cloudinary HTTP ${res.status}`);
}
