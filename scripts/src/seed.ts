/**
 * Deterministic, re-runnable seed. Safe to run repeatedly: every record has a stable id and is
 * upserted. Demo records carry `demo: true` so dashboards can label them.
 *
 *   pnpm seed                 # catalogue, settings, demo accounts, demo orders/service/care records
 *   pnpm seed -- --catalog-only
 */
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { CATEGORIES, DEFAULT_BUSINESS_ID, addMonths, quote, referralCodeFor, type PricedProduct } from "@purora/domain";
import { CATALOG } from "@purora/domain/catalog";
import { initAdmin, services } from "./admin";

const BID = process.env.PURORA_BUSINESS_ID ?? DEFAULT_BUSINESS_ID;
const catalogOnly = process.argv.includes("--catalog-only");
const { db, auth } = services(initAdmin());
const cloudinaryBase = process.env.CLOUDINARY_CLOUD_NAME ? `https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/purora/products` : null;

async function seedCatalog() {
  const batch = db.batch();
  for (const c of CATEGORIES) batch.set(db.collection("categories").doc(c.id), { ...c, businessId: BID, order: CATEGORIES.indexOf(c) });
  for (const p of CATALOG) {
    const { imagePrompt: _ip, ...rest } = p;
    const ref = db.collection("products").doc(p.id);
    const existing = await ref.get();
    // Never overwrite live stock or admin price edits on re-seed; only fill in catalogue content.
    const live = existing.exists ? { stock: existing.get("stock"), retailPrice: existing.get("retailPrice"), dealerPrice: existing.get("dealerPrice"), discountPercent: existing.get("discountPercent"), active: existing.get("active") } : {};
    batch.set(ref, {
      ...rest,
      ...live,
      imageUrl: process.env.USE_CLOUDINARY_IMAGES === "1" && cloudinaryBase ? `${cloudinaryBase}/${p.id}.jpg` : null,
      searchTerms: [...new Set(`${p.name} ${p.brand} ${p.category} ${p.sku}`.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1))],
      businessId: BID,
      demo: false,
      updatedAt: FieldValue.serverTimestamp(),
      ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });
  }
  batch.set(db.collection("settings").doc("referral"), { enabled: true, referrerRewardPaise: 20000, minQualifyingOrderPaise: 100000, maxRewardsPerReferrer: 10, note: "Demo policy: ₹200 store credit when a referred customer's first order (₹1,000+) is delivered. Edit in Command → Settings." }, { merge: true });
  batch.set(db.collection("settings").doc("store"), { name: "PURORA", supportPhone: "+91 80000 00000", supportEmail: "support@purora.example", freeDeliveryFromPaise: 99900, deliveryFeePaise: 7900, businessId: BID }, { merge: true });
  await batch.commit();
  console.log(`✓ ${CATALOG.length} products, ${CATEGORIES.length} categories, settings`);
}

const password = process.env.SEED_DEMO_PASSWORD ?? `Purora-${randomBytes(4).toString("hex")}`;
const ACCOUNTS = [
  { key: "admin", email: "admin@purora.demo", fullName: "Asha Menon", role: "admin", phone: "9000000001" },
  { key: "customer", email: "customer@purora.demo", fullName: "Rohan Iyer", role: "customer", phone: "9000000002" },
  { key: "dealer", email: "dealer@purora.demo", fullName: "Meera Pillai", role: "dealer", phone: "9000000003", dealer: { status: "APPROVED", tier: "SILVER", businessName: "Pillai Water Solutions", gstin: "32ABCDE1234F1Z5", city: "Kochi" } },
  { key: "dealer-pending", email: "newdealer@purora.demo", fullName: "Karthik Rao", role: "dealer", phone: "9000000004", dealer: { status: "PENDING_APPROVAL", tier: "STANDARD", businessName: "Rao Aqua Traders", gstin: "", city: "Mysuru" } },
  { key: "technician", email: "tech@purora.demo", fullName: "Imran Shaikh", role: "technician", phone: "9000000005" },
] as const;

async function upsertUser(a: (typeof ACCOUNTS)[number]) {
  let uid: string;
  try {
    uid = (await auth.getUserByEmail(a.email)).uid;
    await auth.updateUser(uid, { password, displayName: a.fullName });
  } catch {
    uid = (await auth.createUser({ email: a.email, password, displayName: a.fullName, emailVerified: true })).uid;
  }
  await auth.setCustomUserClaims(uid, { role: a.role, bid: BID });
  const code = referralCodeFor(uid);
  await db.collection("users").doc(uid).set({
    uid, email: a.email, fullName: a.fullName, phone: a.phone, role: a.role, businessId: BID, demo: true,
    referralCode: code, referralCredit: 0, referralCount: 0, favourites: [],
    addresses: [{ label: "Home", name: a.fullName, phone: a.phone, line1: "14 Lake View Road", line2: "Panampilly Nagar", city: "Kochi", state: "Kerala", pincode: "682036", lat: 9.9583, lng: 76.2943 }],
    ...("dealer" in a ? { dealer: { ...a.dealer, appliedAt: Timestamp.fromDate(new Date("2026-11-20")) } } : {}),
    acceptedTermsAt: FieldValue.serverTimestamp(), createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
  await db.collection("referralCodes").doc(code).set({ uid, businessId: BID });
  return uid;
}

async function seedDemoActivity(uids: Record<string, string>) {
  const products = new Map<string, PricedProduct & { image: string; sku: string; category: string }>(CATALOG.map((p) => [p.id, { ...p, stock: 10_000 }]));
  const customer = uids.customer!;
  const dealer = uids.dealer!;
  const addr = { label: "Home", name: "Rohan Iyer", phone: "9000000002", line1: "14 Lake View Road", line2: "Panampilly Nagar", city: "Kochi", state: "Kerala", pincode: "682036", lat: 9.9583, lng: 76.2943 };
  const orders = [
    { id: "demo-order-1", user: customer, mode: "retail" as const, lines: [{ productId: "pur-ro-aster", quantity: 1 }], status: "DELIVERED", daysAgo: 24 },
    { id: "demo-order-2", user: customer, mode: "retail" as const, lines: [{ productId: "pur-kit-classic", quantity: 1 }, { productId: "pur-acc-tds-meter", quantity: 1 }], status: "SHIPPED", daysAgo: 6 },
    { id: "demo-order-3", user: dealer, mode: "wholesale" as const, lines: [{ productId: "pur-cto-block", quantity: 40 }, { productId: "pur-sed-10in", quantity: 40 }], status: "DELIVERED", daysAgo: 15 },
    { id: "demo-order-4", user: dealer, mode: "wholesale" as const, lines: [{ productId: "kelvra-ro-compact", quantity: 4 }], status: "PROCESSING", daysAgo: 3 },
    { id: "demo-order-5", user: customer, mode: "retail" as const, lines: [{ productId: "monsoon-uf-gravity", quantity: 1 }], status: "CANCELLED", daysAgo: 10 },
  ];
  for (const o of orders) {
    const q = quote(o.lines, products, o.mode, "SILVER");
    const at = Timestamp.fromMillis(Date.now() - o.daysAgo * 86_400_000);
    await db.collection("orders").doc(o.id).set({
      id: o.id, number: `PUR-DEMO-${o.id.slice(-1)}`, businessId: BID, userId: o.user, channel: o.mode, demo: true,
      customer: { name: o.mode === "retail" ? "Rohan Iyer" : "Meera Pillai", email: o.mode === "retail" ? "customer@purora.demo" : "dealer@purora.demo", phone: addr.phone, businessName: o.mode === "wholesale" ? "Pillai Water Solutions" : null },
      lines: q.lines.map((l) => ({ ...l, sku: products.get(l.productId)!.sku, image: products.get(l.productId)!.image, imageUrl: null, category: products.get(l.productId)!.category })),
      itemCount: q.lines.reduce((s, l) => s + l.quantity, 0), subtotal: q.subtotal, savings: q.savings, deliveryFee: q.deliveryFee, creditApplied: 0, total: q.total, currency: "INR",
      address: addr, note: null, paymentMethod: "COD", paymentStatus: o.status === "DELIVERED" ? "COLLECTED" : "PENDING_COLLECTION", status: o.status,
      statusHistory: [{ status: "CONFIRMED", at, by: "system", note: "Demo record" }, ...(o.status !== "CONFIRMED" ? [{ status: o.status, at: Timestamp.fromMillis(at.toMillis() + 86_400_000), by: "system", note: "Demo record" }] : [])],
      createdAt: at, updatedAt: at,
    });
  }
  const installed = new Date(Date.now() - 200 * 86_400_000).toISOString().slice(0, 10);
  const aster = CATALOG.find((p) => p.id === "pur-ro-aster")!;
  await db.collection("registrations").doc("demo-reg-1").set({
    id: "demo-reg-1", userId: customer, businessId: BID, demo: true, productId: aster.id, productName: aster.name, productImage: aster.image, category: aster.category, platform: aster.platform,
    serialNumber: "AST7-2605-0042", purchasedOn: installed, installedOn: installed, warrantyMonths: aster.warrantyMonths, warrantyExpiresOn: addMonths(installed, aster.warrantyMonths),
    maintenance: aster.maintenance, lastServiced: {}, orderId: "demo-order-1", serviceCount: 0, createdAt: Timestamp.fromDate(new Date(installed)),
  });
  const soon = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  await db.collection("serviceRequests").doc("demo-srv-1").set({
    id: "demo-srv-1", ticket: "SRV-DEMO01", businessId: BID, userId: customer, demo: true,
    customer: { name: "Rohan Iyer", phone: addr.phone, email: "customer@purora.demo" }, productId: aster.id, productName: aster.name, registrationId: "demo-reg-1",
    type: "FILTER_CHANGE", description: "Pre-filter looks brown and flow has slowed down over the past week.", date: soon, window: "09:00-12:00", address: addr, photoUrl: null,
    status: "REQUESTED", technicianId: null, technicianName: null, notes: [], partsUsed: [], history: [{ status: "REQUESTED", at: Timestamp.now(), by: "demo" }],
    createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
  });
  console.log("✓ demo orders, Care Passport and service request (all flagged demo: true)");
}

await seedCatalog();
if (!catalogOnly) {
  const uids: Record<string, string> = {};
  for (const a of ACCOUNTS) uids[a.key] = await upsertUser(a);
  await seedDemoActivity(uids);
  const out = resolve(import.meta.dirname, "../.demo-accounts.local.json");
  writeFileSync(out, JSON.stringify({ password, accounts: ACCOUNTS.map((a) => ({ role: a.key, email: a.email })) }, null, 2));
  console.log(`✓ ${ACCOUNTS.length} demo accounts (password written to scripts/.demo-accounts.local.json — not committed)`);
  for (const a of ACCOUNTS) console.log(`   ${a.key.padEnd(15)} ${a.email}`);
}
process.exit(0);
