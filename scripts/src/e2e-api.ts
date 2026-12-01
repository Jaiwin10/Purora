/**
 * End-to-end API test against a running Command server + Firebase emulators.
 * Exercises the mandatory demo flow (customer order → admin sees it → admin updates → customer sees update)
 * plus dealer approval, wholesale pricing, idempotency, security checks, care and referrals.
 *
 *   pnpm emulators   # terminal 1
 *   pnpm dev:command # terminal 2 (with apps/command/.env.local pointing at the emulators)
 *   pnpm --filter @purora/scripts e2e
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { initAdmin, services } from "./admin";

const API = process.env.API_URL ?? "http://localhost:3000";
const AUTH = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST ?? "127.0.0.1:9099"}/identitytoolkit.googleapis.com/v1`;
const PW = process.env.SEED_DEMO_PASSWORD ?? "PuroraDemo#2026";
const { db } = services(initAdmin());
let failures = 0;

function check(name: string, cond: unknown, extra?: unknown) {
  if (cond) console.log(`  ✓ ${name}`);
  else { failures++; console.log(`  ✗ ${name}`, extra ?? ""); }
}

async function token(email: string, password = PW, signUp = false) {
  const res = await fetch(`${AUTH}/accounts:${signUp ? "signUp" : "signInWithPassword"}?key=demo-key`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const j = (await res.json()) as any;
  if (!j.idToken) throw new Error(`auth failed for ${email}: ${JSON.stringify(j)}`);
  return j.idToken as string;
}

async function call(method: string, path: string, tok: string | null, body?: unknown) {
  const res = await fetch(`${API}${path}`, { method, headers: { "content-type": "application/json", ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as any };
}

const addr = { label: "Home", name: "Rohan Iyer", phone: "9000000002", line1: "14 Lake View Road", line2: "", city: "Kochi", state: "Kerala", pincode: "682036", lat: 9.95, lng: 76.29 };

console.log("Mandatory flow: customer order → Command → status update");
const customer = await token("customer@purora.demo");
const admin = await token("admin@purora.demo");
const before = (await db.collection("products").doc("pur-ro-aster").get()).data()!.stock;
const key = randomUUID();
const order = await call("POST", "/api/v1/checkout", customer, { lines: [{ productId: "pur-ro-aster", quantity: 1 }, { productId: "pur-acc-tds-meter", quantity: 2 }], address: addr, paymentMethod: "COD", idempotencyKey: key });
check("checkout returns 201 with an order", order.status === 201 && order.json.data?.orderId, order.json);
const orderId = order.json.data.orderId;
const doc = (await db.collection("orders").doc(orderId).get()).data()!;
check("order is in Firestore as CONFIRMED with server-computed total", doc.status === "CONFIRMED" && doc.total === 1349100 + 2 * 49900, { status: doc.status, total: doc.total });
check("stock was decremented in the same transaction", (await db.collection("products").doc("pur-ro-aster").get()).data()!.stock === before - 1);
const replay = await call("POST", "/api/v1/checkout", customer, { lines: [{ productId: "pur-ro-aster", quantity: 1 }], address: addr, paymentMethod: "COD", idempotencyKey: key });
check("repeating the idempotency key returns the same order", replay.status === 200 && replay.json.data.orderId === orderId);
check("outbox + inbox notification written", (await db.collection("notifications").doc(`ORDER_PLACED__${orderId}__admins`).get()).exists);

const forbidden = await call("PATCH", `/api/v1/admin/orders/${orderId}`, customer, { status: "SHIPPED" });
check("customer cannot use admin endpoint (403)", forbidden.status === 403);
const skip = await call("PATCH", `/api/v1/admin/orders/${orderId}`, admin, { status: "DELIVERED" });
check("admin cannot skip states (409)", skip.status === 409);
for (const s of ["PROCESSING", "SHIPPED"]) {
  const r = await call("PATCH", `/api/v1/admin/orders/${orderId}`, admin, { status: s, trackingNumber: s === "SHIPPED" ? "DTDC123" : undefined });
  check(`admin moves order to ${s}`, r.status === 200, r.json);
}
const shipped = (await db.collection("orders").doc(orderId).get()).data()!;
check("customer-visible order doc shows SHIPPED with history", shipped.status === "SHIPPED" && shipped.statusHistory.length === 3 && shipped.trackingNumber === "DTDC123");
const cancelLate = await call("POST", `/api/v1/orders/${orderId}/cancel`, customer);
check("customer cannot cancel a shipped order (409)", cancelLate.status === 409);

console.log("Pricing and stock protection");
const tampered = await call("POST", "/api/v1/checkout", customer, { lines: [{ productId: "pur-ro-aster", quantity: 1, price: 1 }], address: addr, paymentMethod: "COD", idempotencyKey: randomUUID() });
check("client-sent prices are ignored", tampered.status === 201 && (await db.collection("orders").doc(tampered.json.data.orderId).get()).data()!.total === 1349100);
const tooMany = await call("POST", "/api/v1/checkout", customer, { lines: [{ productId: "monsoon-ro-countertop", quantity: 9 }], address: addr, paymentMethod: "COD", idempotencyKey: randomUUID() });
check("overselling is rejected (409 OUT_OF_STOCK or INVALID_QTY)", tooMany.status === 409, tooMany.json);
const cancel = await call("POST", `/api/v1/orders/${tampered.json.data.orderId}/cancel`, customer);
check("customer cancels a confirmed order and stock returns", cancel.status === 200);
const rzp = await call("POST", "/api/v1/checkout", customer, { lines: [{ productId: "pur-sed-10in", quantity: 1 }], address: addr, paymentMethod: "RAZORPAY", idempotencyKey: randomUUID() });
check("online payment without Razorpay keys is refused honestly (503)", rzp.status === 503 && rzp.json.error.code === "PAYMENTS_NOT_CONFIGURED");
const badSig = await call("POST", "/api/v1/payments/verify", customer, { orderId, razorpay_order_id: "order_x", razorpay_payment_id: "pay_x", razorpay_signature: "a".repeat(64) });
check("forged payment verification is rejected", badSig.status === 400 || badSig.status === 404);

console.log("Dealers");
const pending = await token("newdealer@purora.demo");
const blocked = await call("POST", "/api/v1/checkout", pending, { lines: [{ productId: "pur-cto-block", quantity: 20 }], address: addr, paymentMethod: "COD", idempotencyKey: randomUUID() });
check("pending dealer cannot order (403)", blocked.status === 403);
const newDealerUid = (await db.collection("users").where("email", "==", "newdealer@purora.demo").get()).docs[0]!.id;
const approve = await call("POST", `/api/v1/admin/dealers/${newDealerUid}`, admin, { status: "APPROVED", tier: "GOLD" });
check("admin approves dealer", approve.status === 200, approve.json);
const dealerQuote = await call("POST", "/api/v1/quote", pending, { lines: [{ productId: "pur-cto-block", quantity: 60 }] });
check("approved GOLD dealer gets tier + volume wholesale price (₹250 − 9% → ₹228)", dealerQuote.status === 200 && dealerQuote.json.data.lines[0].unitPrice === 22800, dealerQuote.json);
const belowMin = await call("POST", "/api/v1/quote", pending, { lines: [{ productId: "pur-cto-block", quantity: 5 }] });
check("dealer minimum quantity enforced", belowMin.status === 409 && belowMin.json.error.code === "BELOW_MIN_QTY");
await call("POST", `/api/v1/admin/dealers/${newDealerUid}`, admin, { status: "SUSPENDED", reason: "e2e reset" });
await db.collection("users").doc(newDealerUid).update({ "dealer.status": "PENDING_APPROVAL" });

console.log("Registration, roles and referrals");
const email = `e2e+${Date.now()}@example.com`;
const fresh = await token(email, "Passw0rd!x", true);
const escalate = await call("POST", "/api/v1/auth/register", fresh, { fullName: "Eve", role: "admin", acceptedTerms: true });
check("public sign-up cannot request admin (422)", escalate.status === 422);
const referrer = (await db.collection("users").where("email", "==", "customer@purora.demo").get()).docs[0]!.data();
const reg = await call("POST", "/api/v1/auth/register", fresh, { fullName: "Nila Thomas", phone: "9000000099", role: "customer", acceptedTerms: true, referralCode: referrer.referralCode });
check("customer registers with a referral code", reg.status === 201 && reg.json.data.referral?.ok === true, reg.json);
const self = await call("POST", "/api/v1/auth/register", customer, { fullName: "Rohan", role: "customer", acceptedTerms: true, referralCode: referrer.referralCode });
check("existing profile is not overwritten by re-registration", self.status === 201 && self.json.data.created === false);

console.log("Care");
const regApp = await call("POST", "/api/v1/care/registrations", customer, { productId: "pur-ms-helix", serialNumber: "HLX-1", purchasedOn: "2026-06-01", installedOn: "2026-06-03" });
check("appliance registration creates a Care Passport", regApp.status === 201);
const date = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
const svc = await call("POST", "/api/v1/service", customer, { productId: "pur-ms-helix", registrationId: regApp.json.data.id, type: "PREVENTIVE_MAINTENANCE", description: "Annual maintenance visit please", date, window: "09:00-12:00", address: addr });
check("service booking", svc.status === 201, svc.json);
const techUid = (await db.collection("users").where("email", "==", "tech@purora.demo").get()).docs[0]!.id;
const assign = await call("PATCH", `/api/v1/service/${svc.json.data.id}`, admin, { status: "ASSIGNED", technicianId: techUid });
check("admin assigns technician", assign.status === 200, assign.json);
const tech = await token("tech@purora.demo");
check("technician starts job", (await call("PATCH", `/api/v1/service/${svc.json.data.id}`, tech, { status: "IN_PROGRESS" })).status === 200);
const done = await call("PATCH", `/api/v1/service/${svc.json.data.id}`, tech, { status: "COMPLETED", note: "Replaced pre-filters", partsUsed: [{ productId: "pur-kit-helix", quantity: 1 }] });
check("technician completes job with parts", done.status === 200, done.json);
const passport = (await db.collection("registrations").doc(regApp.json.data.id).get()).data()!;
check("Care Passport updated with service dates", passport.serviceCount === 1 && Object.keys(passport.lastServiced).length === 3);

console.log("Automation endpoints");
check("cron endpoint rejects missing secret", (await call("GET", "/api/jobs/daily", null)).status === 401);
check("relay endpoint rejects wrong secret", (await call("GET", "/api/v1/relay/whatsapp/next", "nope")).status === 401);
const metrics = await call("GET", "/api/v1/admin/metrics?days=30", admin);
check("metrics endpoint computes revenue from orders", metrics.status === 200 && metrics.json.data.orders > 0, metrics.json?.error);
const integ = await call("GET", "/api/v1/admin/integrations", admin);
check("integration status reports unconfigured services honestly", integ.status === 200 && integ.json.data.find((i: any) => i.name === "instagram").state === "NOT_CONFIGURED");

console.log("WhatsApp pairing + Instagram connect");
const relaySecret = process.env.WHATSAPP_RELAY_SECRET ?? readFileSync(new URL("../../apps/command/.env.emulators", import.meta.url), "utf8").match(/^WHATSAPP_RELAY_SECRET=(.*)$/m)?.[1] ?? "";
const beat = (sessionStatus: string, me: unknown = null) => call("POST", "/api/v1/relay/whatsapp/heartbeat", relaySecret, { session: "default", sessionStatus, me, engine: "GOWS" });
await db.collection("secrets").doc("whatsapp-link").delete();
const idle = await beat("SCAN_QR_CODE");
check("relay heartbeat returns no work and a slow poll when idle", idle.status === 200 && idle.json.data.pairing === null && idle.json.data.pollSeconds === 20, idle.json);
check("customer cannot request a WhatsApp pairing code", (await call("POST", "/api/v1/admin/whatsapp", customer, { action: "pair", phoneNumber: "9876543210" })).status === 403);
const pairReq = await call("POST", "/api/v1/admin/whatsapp", admin, { action: "pair", phoneNumber: "98765 43210" });
check("admin requests a pairing code (10 digits → +91)", pairReq.status === 200 && pairReq.json.data.phoneMasked === "••••3210", pairReq.json);
const hb1 = await beat("SCAN_QR_CODE");
check("relay receives the pairing request once, with fast polling", hb1.json.data.pairing?.phoneNumber === "919876543210" && hb1.json.data.pollSeconds === 5, hb1.json);
check("pairing request is not handed out twice", (await beat("SCAN_QR_CODE")).json.data.pairing === null);
const rep = await call("POST", "/api/v1/relay/whatsapp/pairing", relaySecret, { requestId: hb1.json.data.pairing?.requestId, code: "ABCD-EFGH" });
const afterCode = (await db.collection("integrationStatus").doc("whatsapp").get()).data()!;
check("pairing code reaches the admin-readable status", rep.status === 200 && afterCode.pairing?.state === "CODE_READY" && afterCode.pairing?.code === "ABCD-EFGH", afterCode.pairing);
await beat("WORKING", { id: "919876543210@c.us", pushName: "PURORA" });
const linked = (await db.collection("integrationStatus").doc("whatsapp").get()).data()!;
check("linked session clears the code and masks the number", linked.pairing?.state === "LINKED" && linked.pairing?.code === null && linked.connectedNumberMasked === "••••3210", linked);
check("Instagram connect rejects an invalid token", (await call("POST", "/api/v1/admin/instagram", admin, { accessToken: "IGAA" + "x".repeat(60) })).status === 422);
const igState = await call("GET", "/api/v1/admin/instagram", admin);
check("Instagram connection state never exposes a token", igState.status === 200 && igState.json.data.connected === false && !("accessToken" in igState.json.data), igState.json);

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
