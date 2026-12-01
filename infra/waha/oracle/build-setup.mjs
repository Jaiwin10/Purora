#!/usr/bin/env node
// Builds the single-file Oracle Cloud setup script (cloud-init user data) from ../docker-compose.yml and ../relay.
// Usage:
//   PURORA_API_URL=https://your-app.vercel.app WHATSAPP_RELAY_SECRET=... node infra/waha/oracle/build-setup.mjs > purora-oracle-setup.sh
// The output contains the relay secret: keep it out of git; upload it only into your own Oracle console.
import { readFileSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
const api = (process.env.PURORA_API_URL ?? "").replace(/\/$/, "");
const secret = process.env.WHATSAPP_RELAY_SECRET ?? "";
if (!/^https:\/\/[A-Za-z0-9.-]+(:\d+)?(\/[A-Za-z0-9._~/-]*)?$/.test(api)) throw new Error("Set PURORA_API_URL to your https:// deployment URL.");
if (!/^[A-Za-z0-9_-]{16,200}$/.test(secret)) throw new Error("Set WHATSAPP_RELAY_SECRET (16+ letters, digits, - or _), the same value as on Vercel.");
const compose = readFileSync(here("../docker-compose.yml"), "utf8").trimEnd();
const relay = readFileSync(here("../relay/index.mjs"), "utf8").trimEnd();
for (const [name, text] of [["compose", compose], ["relay", relay]]) if (/PURORA_EOF_/.test(text)) throw new Error(`${name} contains a heredoc marker`);
const out = readFileSync(here("./setup.template.sh"), "utf8")
  .replace("__COMPOSE__", () => compose)
  .replace("__RELAY__", () => relay)
  .replace("__API__", () => api)
  .replace("__SECRET__", () => secret);
// OCI limits instance user data to 32 KB once base64-encoded.
const encoded = Buffer.byteLength(Buffer.from(out).toString("base64"));
if (encoded > 32_000) throw new Error(`Setup script too large for cloud-init (${encoded} bytes encoded).`);
process.stdout.write(out);
