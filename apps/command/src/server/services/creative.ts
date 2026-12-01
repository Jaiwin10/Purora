import "server-only";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import opentype from "opentype.js";
import { formatINR, retailUnitPrice } from "@purora/domain";
import { env } from "../env";

const ASSETS = join(process.cwd(), "src/server/assets");
let fonts: { display: opentype.Font; text: opentype.Font; textBold: opentype.Font; fallback: opentype.Font } | null = null;
function loadFonts() {
  if (fonts) return fonts;
  const load = (f: string) => {
    const b = readFileSync(join(ASSETS, "fonts", f));
    return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  };
  fonts = { display: load("Sora-Bold.ttf"), text: load("Manrope-Medium.ttf"), textBold: load("Manrope-Bold.ttf"), fallback: load("Manrope-Bold-ext.ttf") };
  return fonts;
}

function wrap(font: opentype.Font, text: string, size: number, maxWidth: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (width(font, test, size) <= maxWidth) cur = test;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1]!.replace(/\s*\S*$/, "") + "…";
    return kept;
  }
  return lines;
}

/** Splits text into runs so glyphs missing from the primary font (e.g. ₹) use the fallback font. */
function runs(font: opentype.Font, text: string) {
  const fb = loadFonts().fallback;
  const out: { font: opentype.Font; text: string }[] = [];
  for (const ch of text) {
    const f = font.charToGlyphIndex(ch) > 0 || ch === " " ? font : fb;
    const last = out[out.length - 1];
    if (last && last.font === f) last.text += ch;
    else out.push({ font: f, text: ch });
  }
  return out;
}

const width = (font: opentype.Font, text: string, size: number) => runs(font, text).reduce((w, r) => w + r.font.getAdvanceWidth(r.text, size), 0);

function path(font: opentype.Font, text: string, x: number, y: number, size: number, fill: string) {
  let cx = x;
  return runs(font, text)
    .map((r) => {
      const d = r.font.getPath(r.text, cx, y, size).toPathData(2);
      cx += r.font.getAdvanceWidth(r.text, size);
      return `<path d="${d}" fill="${fill}"/>`;
    })
    .join("");
}

export interface CreativeProduct {
  id: string;
  name: string;
  brand: string;
  image: string;
  imageUrl?: string | null;
  retailPrice: number;
  dealerPrice: number;
  discountPercent: number;
  dealerMinQty: number;
  stock: number;
  active: boolean;
}

export async function productPhoto(p: { image: string; imageUrl?: string | null }): Promise<Buffer> {
  const local = join(process.cwd(), "public", p.image);
  if (existsSync(local)) return readFileSync(local);
  const url = p.imageUrl ?? `${env.publicWebUrl}/${p.image}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Product image unavailable (${res.status}) at ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/** A procedural brand background, used when no AI image provider is configured (labelled as such). */
function proceduralBackground(w: number, h: number, seed: number) {
  const hue = [175, 195, 160, 210][seed % 4];
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <radialGradient id="a" cx="25%" cy="20%" r="70%"><stop offset="0" stop-color="hsl(${hue},55%,42%)"/><stop offset="1" stop-color="#101719" stop-opacity="0"/></radialGradient>
    <radialGradient id="b" cx="85%" cy="75%" r="60%"><stop offset="0" stop-color="#86AFFF" stop-opacity=".45"/><stop offset="1" stop-color="#101719" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="#101719"/><rect width="100%" height="100%" fill="url(#a)"/><rect width="100%" height="100%" fill="url(#b)"/>
</svg>`);
}

export interface CreativeCopy {
  headline: string;
  subline: string;
  cta: string;
}

/**
 * Composes the final creative. The catalogue product photo is placed unaltered (only scaled and
 * corner-masked); all text is rendered from validated copy and catalogue prices, never by an image model.
 */
export async function composeCreative(opts: {
  product: CreativeProduct;
  copy: CreativeCopy;
  background: Buffer | null;
  format: "feed" | "status";
  seed?: number;
}) {
  const { product, copy, format } = opts;
  const W = 1080;
  const H = format === "feed" ? 1350 : 1920;
  const f = loadFonts();

  const bg = opts.background
    ? await sharp(opts.background).resize(W, H, { fit: "cover" }).modulate({ brightness: 0.82, saturation: 0.95 }).toBuffer()
    : await sharp(proceduralBackground(W, H, opts.seed ?? 0)).png().toBuffer();

  const cardSize = format === "feed" ? 700 : 820;
  const cardX = (W - cardSize) / 2;
  const cardY = format === "feed" ? 150 : 300;
  const radius = 44;
  const photo = await sharp(await productPhoto(product))
    .resize(cardSize, cardSize, { fit: "cover" })
    .composite([{ input: Buffer.from(`<svg width="${cardSize}" height="${cardSize}"><rect width="${cardSize}" height="${cardSize}" rx="${radius}" fill="#fff"/></svg>`), blend: "dest-in" }])
    .png()
    .toBuffer();
  const shadow = await sharp(Buffer.from(`<svg width="${cardSize + 160}" height="${cardSize + 160}"><rect x="80" y="100" width="${cardSize}" height="${cardSize}" rx="${radius}" fill="#000" fill-opacity=".55"/></svg>`))
    .blur(36)
    .png()
    .toBuffer();

  const price = formatINR(retailUnitPrice(product));
  const textTop = cardY + cardSize + (format === "feed" ? 92 : 140);
  const headLines = wrap(f.display, copy.headline, 58, W - 160, 2);
  const subLines = wrap(f.text, copy.subline, 31, W - 160, 2);
  let y = textTop;
  const parts: string[] = [];
  for (const l of headLines) {
    parts.push(path(f.display, l, 80, y, 58, "#F4F2EA"));
    y += 68;
  }
  y += 6;
  for (const l of subLines) {
    parts.push(path(f.text, l, 80, y, 31, "#C9D3D1"));
    y += 42;
  }
  // Price chip and CTA, computed from catalogue data.
  const chipY = H - (format === "feed" ? 92 : 200);
  const priceW = width(f.textBold, price, 36) + 56;
  parts.push(`<rect x="80" y="${chipY - 50}" width="${priceW}" height="70" rx="35" fill="#D7F36A"/>`);
  parts.push(path(f.textBold, price, 108, chipY - 3, 36, "#101719"));
  if (product.discountPercent > 0) {
    const off = `${product.discountPercent}% off`;
    parts.push(path(f.text, off, 80 + priceW + 22, chipY - 4, 30, "#D7F36A"));
  }
  const cta = copy.cta.slice(0, 28);
  const ctaW = width(f.textBold, cta, 28);
  parts.push(path(f.textBold, cta, W - 80 - ctaW, chipY - 4, 28, "#F4F2EA"));
  // Wordmark label (text), next to the unaltered logo tile.
  parts.push(path(f.textBold, "PURORA", 168, 96, 28, "#F4F2EA"));
  parts.push(path(f.text, product.brand === "PURORA" ? "Signature range" : product.brand, 168, 128, 22, "#9FB2B0"));

  const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
    <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#101719" stop-opacity=".35"/><stop offset=".4" stop-color="#101719" stop-opacity=".05"/><stop offset=".6" stop-color="#101719" stop-opacity=".6"/><stop offset="1" stop-color="#101719" stop-opacity=".94"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#fade)"/></svg>`);
  const text = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${parts.join("")}</svg>`);

  const logo = await sharp(readFileSync(join(ASSETS, "brand/purora-tile-192.png"))).resize(72, 72, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();

  return sharp(bg)
    .composite([
      { input: fade, left: 0, top: 0 },
      { input: shadow, left: Math.round(cardX - 80), top: Math.round(cardY - 80) },
      { input: photo, left: Math.round(cardX), top: Math.round(cardY) },
      { input: text, left: 0, top: 0 },
      { input: logo, left: 80, top: 60 },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
}
