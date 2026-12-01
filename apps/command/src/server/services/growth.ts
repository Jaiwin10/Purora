import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import { formatINR, retailUnitPrice, validateMarketingCopy, type ClaimViolation, type Product } from "@purora/domain";
import { adminDb } from "../firebase-admin";
import { env, configured } from "../env";
import { ApiError } from "../http";
import { enqueue } from "../outbox";
import { generateJson } from "../integrations/gemini";
import { generateBackground } from "../integrations/image-ai";
import { uploadImage } from "../integrations/cloudinary";
import { containerStatus, createContainer, publishContainer, mediaDetails, instagramConnected } from "../integrations/instagram";
import { recordIntegration } from "../integrations/status";
import { composeCreative } from "./creative";

const db = () => adminDb();
const MARKETABLE = ["ro", "uv", "uf", "multi", "dispenser", "kit", "accessory", "pump"];

export type Objective = "AWARENESS" | "SALES" | "MAINTENANCE_REMINDER" | "LAUNCH";
export type Tone = "CALM_PREMIUM" | "FRIENDLY" | "TECHNICAL" | "FESTIVE";
export type Platform = "instagram" | "instagram_story" | "whatsapp_status";

export interface CampaignOptions {
  productId: string;
  platforms: Platform[];
  objective: Objective;
  tone: Tone;
  language: string;
  audience?: string;
  source: "daily" | "studio";
  actorUid: string;
}

const CopySchema = z.object({
  headline: z.string().min(4).max(70),
  subline: z.string().min(4).max(130),
  caption: z.string().min(40).max(1500),
  hashtags: z.array(z.string()).min(3).max(15),
  cta: z.string().min(2).max(30),
  backgroundPrompt: z.string().min(10).max(400),
});
export type CampaignCopy = z.infer<typeof CopySchema>;

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    headline: { type: "STRING", description: "Max 60 characters." },
    subline: { type: "STRING", description: "Max 110 characters, one concrete fact from the catalogue." },
    caption: { type: "STRING", description: "Instagram caption, 300-900 characters, no hashtags inside." },
    hashtags: { type: "ARRAY", items: { type: "STRING" }, description: "6-10 hashtags without the # sign." },
    cta: { type: "STRING", description: "Call to action, max 24 characters." },
    backgroundPrompt: { type: "STRING", description: "A photographic background scene for the product card. Describe only the environment: no products, no appliances, no text, no logos, no people." },
  },
  required: ["headline", "subline", "caption", "hashtags", "cta", "backgroundPrompt"],
};

function facts(p: Product) {
  return {
    name: p.name,
    brand: p.brand,
    category: p.category,
    tagline: p.tagline,
    description: p.description,
    specifications: p.specs,
    features: p.features,
    price: formatINR(retailUnitPrice(p)),
    listPrice: formatINR(p.retailPrice),
    discountPercent: p.discountPercent,
    warranty: p.warrantyMonths > 0 ? `${p.warrantyMonths / 12 >= 1 && p.warrantyMonths % 12 === 0 ? `${p.warrantyMonths / 12} year` : `${p.warrantyMonths} month`} warranty` : "no warranty",
    maintenance: p.maintenance.map((m) => `${m.label}: every ${m.intervalMonths} months`),
  };
}

function prompt(p: Product, o: Pick<CampaignOptions, "objective" | "tone" | "language" | "audience" | "platforms">, feedback?: ClaimViolation[]) {
  return `You are the marketing copywriter for PURORA, a water purification retailer in India.
Write ${o.platforms.includes("instagram") ? "an Instagram post" : "a WhatsApp Status"} for ONE product.
Objective: ${o.objective}. Tone: ${o.tone}. Language: ${o.language}.${o.audience ? ` Audience: ${o.audience}.` : ""}

STRICT RULES — the copy is checked automatically and rejected if it breaks any of these:
- Use ONLY facts in PRODUCT_FACTS. Do not invent specifications, features, capacities or prices.
- No certifications or approvals (ISO, BIS, NSF, "certified", etc.).
- No health or medical claims (immunity, disease, detox, cures, "doctor recommended").
- No safety guarantees ("100% safe", "kills 99.9%", "germ-free") and never describe TDS as making water safe or unsafe.
- Any price, discount or warranty you mention must match PRODUCT_FACTS exactly.
- No superlatives like "India's best" or "No. 1".

PRODUCT_FACTS = ${JSON.stringify(facts(p))}
${feedback?.length ? `\nYour previous draft was rejected for: ${feedback.map((v) => `${v.rule} ("${v.match}")`).join("; ")}. Rewrite without these.` : ""}`;
}

function templateCopy(p: Product): CampaignCopy {
  const specs = Object.entries(p.specs).slice(0, 3).map(([k, v]) => `${k}: ${v}`);
  const tags: Record<string, string[]> = {
    ro: ["ROPurifier", "WaterPurifier", "CleanWater", "HomeEssentials"],
    uv: ["UVPurifier", "WaterPurifier", "MunicipalWater", "HomeEssentials"],
    uf: ["UFPurifier", "NoElectricityNeeded", "WaterPurifier"],
    multi: ["WaterPurifier", "ROUVUF", "HomeEssentials"],
    dispenser: ["WaterDispenser", "OfficeEssentials", "HotAndCold"],
    kit: ["FilterChange", "PurifierService", "Maintenance"],
    accessory: ["PurifierAccessories", "HomeWater"],
    pump: ["WaterPump", "HomeWater"],
  };
  return {
    headline: p.tagline.slice(0, 60),
    subline: specs.slice(0, 2).join(" · ").slice(0, 110),
    caption: `${p.name} by ${p.brand}.\n\n${p.description}\n\n${p.features.map((f) => `• ${f}`).join("\n")}\n\nNow ${formatINR(retailUnitPrice(p))}${p.discountPercent ? ` (${p.discountPercent}% off)` : ""}. Available on the PURORA app.`,
    hashtags: ["PURORA", ...(tags[p.category] ?? ["WaterPurifier"])],
    cta: "Shop on PURORA",
    backgroundPrompt: "a calm, bright modern Indian kitchen counter with soft morning light and a blurred plant",
  };
}

const cleanTags = (tags: string[]) => [...new Set(tags.map((t) => t.replace(/[^A-Za-z0-9_]/g, "")).filter((t) => t.length > 1 && t.length < 40))].slice(0, 10);

/** Gemini copy, validated against the catalogue; one corrective retry; deterministic template as a last resort. */
export async function generateCopy(p: Product, o: Pick<CampaignOptions, "objective" | "tone" | "language" | "audience" | "platforms">) {
  if (!configured.gemini()) return { copy: templateCopy(p), source: "template" as const, violations: [] as ClaimViolation[], attempts: 0, error: "Gemini not configured" };
  let feedback: ClaimViolation[] | undefined;
  let lastError = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const raw = await generateJson<unknown>(prompt(p, o, feedback), RESPONSE_SCHEMA);
      const copy = CopySchema.parse(raw);
      copy.hashtags = cleanTags(copy.hashtags);
      const violations = validateMarketingCopy(`${copy.headline}\n${copy.subline}\n${copy.caption}`, p);
      if (!violations.length) return { copy, source: "gemini" as const, violations: [], attempts: attempt, error: null };
      feedback = violations;
      lastError = `Rejected by claim guardrail: ${violations.map((v) => v.rule).join(", ")}`;
    } catch (e) {
      lastError = (e as Error).message;
    }
  }
  return { copy: templateCopy(p), source: "template" as const, violations: feedback ?? [], attempts: 2, error: lastError };
}

async function storeAsset(campaignId: string, kind: "feed" | "status", bytes: Buffer, version: number) {
  if (configured.cloudinary()) {
    const up = await uploadImage(bytes, { folder: "purora/campaigns", publicId: `${campaignId}-${kind}-v${version}` });
    return { url: up.url, host: "cloudinary" as const };
  }
  // Fallback: keep the asset in Firestore (< 1 MB) and serve it from a public route.
  if (bytes.length > 900_000) throw new Error("Creative too large to store without Cloudinary");
  await db().collection("campaigns").doc(campaignId).collection("assets").doc(`${kind}-v${version}`).set({ data: bytes.toString("base64"), contentType: "image/jpeg", createdAt: FieldValue.serverTimestamp() });
  return { url: `${env.publicWebUrl}/api/v1/public/creatives/${campaignId}/${kind}-v${version}`, host: "firestore" as const };
}

async function loadProduct(productId: string): Promise<Product> {
  const snap = await db().collection("products").doc(productId).get();
  const p = snap.data();
  if (!p || p.businessId !== env.businessId) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  return { ...(p as Product), id: snap.id };
}

/** Renders feed + status creatives. The AI only paints the background; the product photo is the catalogue image. */
export async function renderCreatives(campaignId: string, p: Product, copy: CampaignCopy, version: number) {
  let background: Buffer | null = null;
  let backgroundSource: "gemini-image" | "cloudflare-ai" | "procedural" = "procedural";
  let backgroundError: string | null = null;
  if (configured.imageAi()) {
    try {
      background = await generateBackground(
        `Photographic background scene only — no products, no appliances, no bottles, no text, no letters, no logos, no people. ${copy.backgroundPrompt}. Soft natural light, shallow depth of field, premium and calm, aqua and warm neutral tones, empty space in the centre.`,
        "4:5",
      );
      backgroundSource = env.imageProvider === "cloudflare" ? "cloudflare-ai" : "gemini-image";
    } catch (e) {
      backgroundError = (e as Error).message;
    }
  }
  const textCopy = { headline: copy.headline, subline: copy.subline, cta: copy.cta };
  const feed = await composeCreative({ product: p, copy: textCopy, background, format: "feed", seed: version });
  const status = await composeCreative({ product: p, copy: textCopy, background, format: "status", seed: version });
  const [feedAsset, statusAsset] = await Promise.all([storeAsset(campaignId, "feed", feed, version), storeAsset(campaignId, "status", status, version)]);
  return { feedUrl: feedAsset.url, statusUrl: statusAsset.url, host: feedAsset.host, backgroundSource, backgroundError, version };
}

export function fullCaption(copy: Pick<CampaignCopy, "caption" | "hashtags">) {
  return `${copy.caption.trim()}\n\n${copy.hashtags.map((h) => `#${h}`).join(" ")}`.slice(0, 2200);
}

export async function createCampaign(o: CampaignOptions) {
  const p = await loadProduct(o.productId);
  if (!p.active) throw new ApiError(409, "INACTIVE", "This product is not active.");
  const ref = db().collection("campaigns").doc();
  const gen = await generateCopy(p, o);
  const creative = await renderCreatives(ref.id, p, gen.copy, 1);
  const doc = {
    id: ref.id,
    businessId: env.businessId,
    productId: p.id,
    productName: p.name,
    productImage: p.image,
    platforms: o.platforms,
    objective: o.objective,
    tone: o.tone,
    language: o.language,
    audience: o.audience ?? null,
    source: o.source,
    copy: gen.copy,
    copySource: gen.source,
    copyError: gen.error,
    guardrail: { violationsBeforeFix: gen.violations, attempts: gen.attempts },
    creative,
    versions: [{ ...creative, copy: gen.copy, at: Timestamp.now() }],
    status: o.source === "daily" ? "APPROVED" : "DRAFT",
    createdBy: o.actorUid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.set(doc);
  return doc;
}

export async function updateCampaignCopy(campaignId: string, patch: Partial<Pick<CampaignCopy, "headline" | "subline" | "caption" | "hashtags" | "cta">>, actorUid: string) {
  const ref = db().collection("campaigns").doc(campaignId);
  const c = (await ref.get()).data();
  if (!c) throw new ApiError(404, "NOT_FOUND", "Campaign not found.");
  if (c.status === "PUBLISHED") throw new ApiError(409, "LOCKED", "Published campaigns can't be edited.");
  const p = await loadProduct(c.productId);
  const copy = { ...c.copy, ...patch, hashtags: patch.hashtags ? cleanTags(patch.hashtags) : c.copy.hashtags };
  const violations = validateMarketingCopy(`${copy.headline}\n${copy.subline}\n${copy.caption}`, p);
  if (violations.length) throw new ApiError(422, "CLAIM_VIOLATION", `This copy makes claims PURORA can't support: ${violations.map((v) => `"${v.match}"`).join(", ")}`, violations);
  await ref.update({ copy, copySource: "edited", updatedAt: FieldValue.serverTimestamp(), editedBy: actorUid });
  return copy;
}

/** Re-renders the creative (new AI background) — optionally after copy edits — and keeps version history. */
export async function regenerateCreative(campaignId: string) {
  const ref = db().collection("campaigns").doc(campaignId);
  const c = (await ref.get()).data();
  if (!c) throw new ApiError(404, "NOT_FOUND", "Campaign not found.");
  if (c.status === "PUBLISHED") throw new ApiError(409, "LOCKED", "Published campaigns can't be changed.");
  const p = await loadProduct(c.productId);
  const version = (c.versions?.length ?? 0) + 1;
  const creative = await renderCreatives(campaignId, p, c.copy, version);
  await ref.update({ creative, versions: FieldValue.arrayUnion({ ...creative, copy: c.copy, at: Timestamp.now() }), updatedAt: FieldValue.serverTimestamp() });
  return creative;
}

export async function approveCampaign(campaignId: string, actorUid: string) {
  await db().collection("campaigns").doc(campaignId).update({ status: "APPROVED", approvedBy: actorUid, approvedAt: FieldValue.serverTimestamp() });
}

const postId = (campaignId: string, platform: Platform) => `${campaignId}_${platform}`;

/**
 * Publishes a campaign to Instagram. Idempotent: the post document records the container and media
 * ids, so retries resume where they stopped and never create a second post.
 */
export async function publishInstagram(campaignId: string, kind: "feed" | "story" = "feed") {
  const cRef = db().collection("campaigns").doc(campaignId);
  const c = (await cRef.get()).data();
  if (!c) throw new ApiError(404, "NOT_FOUND", "Campaign not found.");
  if (c.status === "DRAFT") throw new ApiError(409, "NOT_APPROVED", "Approve the campaign before publishing.");
  const platform: Platform = kind === "story" ? "instagram_story" : "instagram";
  const ref = db().collection("socialPosts").doc(postId(campaignId, platform));
  const caption = kind === "story" ? c.copy.headline : fullCaption(c.copy);
  const assetUrl: string = kind === "story" ? c.creative.statusUrl : c.creative.feedUrl;

  // Claim the post (prevents two concurrent publishers).
  const existing = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const d = s.data();
    if (d?.status === "PUBLISHED") return d;
    if (d?.lockUntil && (d.lockUntil as Timestamp).toMillis() > Date.now()) throw new ApiError(409, "IN_PROGRESS", "Publishing is already in progress.");
    tx.set(ref, {
      id: ref.id, platform, campaignId, productId: c.productId, productName: c.productName, caption, hashtags: c.copy.hashtags,
      assetUrl, businessId: env.businessId, status: d?.status ?? "PENDING", attempts: (d?.attempts ?? 0) + 1,
      lockUntil: Timestamp.fromMillis(Date.now() + 120_000), createdAt: d?.createdAt ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return null;
  });
  if (existing) return { status: "PUBLISHED", mediaId: existing.mediaId, alreadyPublished: true };

  if (!(await instagramConnected())) {
    await ref.update({ status: "NOT_CONFIGURED", error: "Instagram isn't connected yet. Connect it in Studio (or Publishing on the website), or share it by hand from the app.", lockUntil: FieldValue.delete() });
    await cRef.update({ [`publish.${platform}`]: "NOT_CONFIGURED" });
    return { status: "NOT_CONFIGURED" };
  }
  try {
    let containerId: string | undefined = (await ref.get()).data()?.containerId;
    if (!containerId) {
      containerId = (await createContainer(assetUrl, caption, kind)).id;
      await ref.update({ containerId, status: "CONTAINER_CREATED" });
    }
    for (let i = 0; i < 10; i++) {
      const st = await containerStatus(containerId);
      if (st.status_code === "FINISHED") break;
      if (st.status_code === "PUBLISHED") break;
      if (st.status_code === "ERROR" || st.status_code === "EXPIRED") {
        await ref.update({ containerId: FieldValue.delete() });
        throw new Error(`Container ${st.status_code}: ${st.status ?? ""}`);
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
    const media = await publishContainer(containerId);
    const details = await mediaDetails(media.id).catch(() => null);
    await ref.update({ status: "PUBLISHED", mediaId: media.id, permalink: details?.permalink ?? null, publishedAt: FieldValue.serverTimestamp(), error: FieldValue.delete(), lockUntil: FieldValue.delete() });
    await cRef.update({ ...(kind === "feed" ? { status: "PUBLISHED" } : {}), [`publish.${platform}`]: "PUBLISHED", updatedAt: FieldValue.serverTimestamp() });
    await db().runTransaction(async (tx) => enqueue(tx, { event: "CAMPAIGN_PUBLISHED", entityId: ref.id, to: "admins", title: kind === "story" ? "Instagram story published" : "Instagram post published", body: `${c.productName} is live on Instagram${kind === "story" ? " Stories" : ""}.`, channels: ["push"] }));
    return { status: "PUBLISHED", mediaId: media.id, permalink: details?.permalink ?? null };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 400);
    await ref.update({ status: "FAILED", error: msg, lockUntil: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    await cRef.update({ [`publish.${platform}`]: "FAILED" });
    await db().runTransaction(async (tx) => enqueue(tx, { event: "CAMPAIGN_FAILED", entityId: `${ref.id}_${Date.now()}`, to: "admins", title: "Instagram publish failed", body: msg, channels: ["push"] }));
    return { status: "FAILED", error: msg };
  }
}

/**
 * Prepares the campaign's 9:16 creative as today's WhatsApp Status. WhatsApp has no official API for Status,
 * so the admin posts it from the PURORA Android app in one tap (Studio → WhatsApp Status opens WhatsApp on
 * "My status" with the image and caption) and confirms. It is recorded as SHARED (admin-confirmed), never as
 * an automatic publish.
 */
export async function prepareWhatsAppStatus(campaignId: string) {
  const c = (await db().collection("campaigns").doc(campaignId).get()).data();
  if (!c) throw new ApiError(404, "NOT_FOUND", "Campaign not found.");
  const ref = db().collection("socialPosts").doc(postId(campaignId, "whatsapp_status"));
  const caption = `${c.copy.headline}\n${c.copy.subline}`.slice(0, 650);
  const status = await db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (d?.status === "SHARED") return "SHARED";
    tx.set(ref, {
      id: ref.id, platform: "whatsapp_status", campaignId, productId: c.productId, productName: c.productName,
      caption, hashtags: [], assetUrl: c.creative.statusUrl, status: "READY", error: FieldValue.delete(), businessId: env.businessId,
      readyAt: FieldValue.serverTimestamp(), createdAt: d?.createdAt ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return "READY";
  });
  return { status, postId: ref.id, assetUrl: c.creative.statusUrl as string, caption };
}

/** An admin confirms they posted a creative from the app: WhatsApp Status, or Instagram shared by hand. */
export async function markShared(campaignId: string, platform: Platform, actorUid: string) {
  const c = (await db().collection("campaigns").doc(campaignId).get()).data();
  if (!c) throw new ApiError(404, "NOT_FOUND", "Campaign not found.");
  const ref = db().collection("socialPosts").doc(postId(campaignId, platform));
  const feed = platform === "instagram";
  const status = await db().runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (d?.status === "PUBLISHED") return "PUBLISHED"; // already published through the Instagram API
    tx.set(ref, {
      id: ref.id, platform, campaignId, productId: c.productId, productName: c.productName,
      caption: d?.caption ?? (feed ? fullCaption(c.copy) : platform === "whatsapp_status" ? `${c.copy.headline}\n${c.copy.subline}` : c.copy.headline),
      hashtags: d?.hashtags ?? (feed ? c.copy.hashtags : []), assetUrl: feed ? c.creative.feedUrl : c.creative.statusUrl, businessId: env.businessId,
      status: "SHARED", method: "android-share", sharedBy: actorUid, sharedAt: FieldValue.serverTimestamp(), error: FieldValue.delete(), lockUntil: FieldValue.delete(),
      createdAt: d?.createdAt ?? FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return "SHARED";
  });
  if (status === "SHARED") {
    await db().collection("campaigns").doc(campaignId).update({ [`publish.${platform}`]: "SHARED", updatedAt: FieldValue.serverTimestamp() });
    if (platform === "whatsapp_status") await recordIntegration("whatsapp", true, "Status shared from the PURORA Android app (confirmed by an admin)");
  }
  return { status };
}

/** Deterministic daily pick: in stock, marketable, not promoted in 14 days; featured first, then least recently promoted. */
export async function selectDailyProduct(day: string) {
  const [productsSnap, postsSnap] = await Promise.all([
    db().collection("products").where("active", "==", true).limit(200).get(),
    db().collection("socialPosts").where("businessId", "==", env.businessId).where("createdAt", ">=", Timestamp.fromMillis(Date.now() - 45 * 86_400_000)).orderBy("createdAt", "desc").limit(300).get(),
  ]);
  const lastPromoted = new Map<string, number>();
  for (const d of postsSnap.docs) {
    const t = (d.data().createdAt as Timestamp | undefined)?.toMillis() ?? 0;
    lastPromoted.set(d.data().productId, Math.max(lastPromoted.get(d.data().productId) ?? 0, t));
  }
  const products = productsSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id })).filter((p) => p.businessId === env.businessId);
  const eligible = products.filter((p) => MARKETABLE.includes(p.category) && p.stock > (p.lowStockThreshold ?? 0));
  const fresh = eligible.filter((p) => Date.now() - (lastPromoted.get(p.id) ?? 0) > 14 * 86_400_000);
  const pool = fresh.length ? fresh : eligible;
  if (!pool.length) return null;
  const dayHash = [...day].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  pool.sort((a, b) =>
    Number(b.featured) - Number(a.featured) ||
    (lastPromoted.get(a.id) ?? 0) - (lastPromoted.get(b.id) ?? 0) ||
    ((dayHash ^ hashStr(a.id)) >>> 0) - ((dayHash ^ hashStr(b.id)) >>> 0),
  );
  const chosen = pool[0]!;
  return {
    product: chosen,
    reason: `${chosen.featured ? "Featured, " : ""}${chosen.stock} in stock (threshold ${chosen.lowStockThreshold}), ${lastPromoted.has(chosen.id) ? `last promoted ${new Date(lastPromoted.get(chosen.id)!).toISOString().slice(0, 10)}` : "not promoted in the last 45 days"}; ${fresh.length} of ${eligible.length} eligible products were not promoted in 14 days.`,
  };
}

function hashStr(s: string) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/**
 * The daily automation. Idempotent per calendar day (IST): a lock document prevents duplicate
 * campaigns from repeated or concurrent triggers; a failed run can be retried and resumes.
 */
export async function runDailyCampaign(trigger: "cron" | "manual", actorUid = "scheduler") {
  const day = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const lockRef = db().collection("jobs").doc(`daily-campaign-${day}`);
  const lock = await db().runTransaction(async (tx) => {
    const d = (await tx.get(lockRef)).data();
    if (d?.status === "DONE") return { skip: true as const, campaignId: d.campaignId as string };
    if (d?.status === "RUNNING" && (d.leaseUntil as Timestamp).toMillis() > Date.now()) return { skip: true as const, campaignId: d.campaignId as string | undefined };
    if ((d?.attempts ?? 0) >= 4) return { skip: true as const, campaignId: d!.campaignId as string | undefined, exhausted: true };
    tx.set(lockRef, { job: "daily-campaign", day, status: "RUNNING", trigger, attempts: (d?.attempts ?? 0) + 1, leaseUntil: Timestamp.fromMillis(Date.now() + 5 * 60_000), startedAt: FieldValue.serverTimestamp(), campaignId: d?.campaignId ?? null }, { merge: true });
    return { skip: false as const, campaignId: d?.campaignId as string | undefined };
  });
  if (lock.skip) return { day, skipped: true, campaignId: lock.campaignId ?? null };

  try {
    let campaignId = lock.campaignId;
    let selection: string | null = null;
    if (!campaignId) {
      const pick = await selectDailyProduct(day);
      if (!pick) throw new Error("No eligible product (all inactive or below stock threshold).");
      selection = pick.reason;
      const c = await createCampaign({
        productId: pick.product.id, platforms: ["instagram", "whatsapp_status"], objective: pick.product.category === "kit" ? "MAINTENANCE_REMINDER" : "SALES",
        tone: "CALM_PREMIUM", language: "English", source: "daily", actorUid,
      });
      campaignId = c.id;
      await lockRef.update({ campaignId, productId: pick.product.id, selectionReason: pick.reason });
      await db().collection("campaigns").doc(campaignId).update({ selectionReason: pick.reason, day });
    }
    const ig = await publishInstagram(campaignId);
    const story = await publishInstagram(campaignId, "story").catch((e) => ({ status: "FAILED", error: (e as Error).message }));
    const wa = await prepareWhatsAppStatus(campaignId);
    if (wa.status === "READY") {
      await db().runTransaction(async (tx) => enqueue(tx, { event: "WHATSAPP_STATUS_READY", entityId: wa.postId, to: "admins", title: "Today's WhatsApp Status is ready", body: "Open PURORA → Studio and tap WhatsApp Status — it opens WhatsApp ready to post.", channels: ["push"] }));
    }
    const done = ig.status === "PUBLISHED" || ig.status === "NOT_CONFIGURED";
    await lockRef.update({ status: done ? "DONE" : "FAILED", instagram: ig.status, instagramStory: story.status, whatsapp: wa.status, finishedAt: FieldValue.serverTimestamp(), leaseUntil: FieldValue.delete(), error: "error" in ig ? ig.error : FieldValue.delete() });
    await recordIntegration("scheduler", true, `Daily campaign ${day}: Instagram ${ig.status}, story ${story.status}, WhatsApp ${wa.status}`);
    return { day, skipped: false, campaignId, selection, instagram: ig, instagramStory: story, whatsapp: wa };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 400);
    await lockRef.update({ status: "FAILED", error: msg, leaseUntil: FieldValue.delete(), finishedAt: FieldValue.serverTimestamp() });
    await recordIntegration("scheduler", false, `Daily campaign ${day} failed: ${msg}`);
    throw e;
  }
}
