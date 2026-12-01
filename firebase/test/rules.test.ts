import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from "firebase/firestore";

let env: RulesTestEnvironment;
const B = "purora-demo";

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-purora",
    firestore: { rules: readFileSync(resolve(import.meta.dirname, "../firestore.rules"), "utf8") },
  });
});
afterAll(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "products/p1"), { businessId: B, active: true, name: "Aster", stock: 5 });
    await setDoc(doc(db, "products/p2"), { businessId: B, active: false, name: "Old", stock: 0 });
    await setDoc(doc(db, "users/alice"), { businessId: B, role: "customer", fullName: "Alice", email: "a@x.com" });
    await setDoc(doc(db, "users/dave"), { businessId: B, role: "dealer", fullName: "Dave", dealer: { status: "PENDING_APPROVAL" } });
    await setDoc(doc(db, "orders/o1"), { businessId: B, userId: "alice", status: "CONFIRMED", total: 100 });
    await setDoc(doc(db, "orders/o2"), { businessId: B, userId: "bob", status: "CONFIRMED", total: 200 });
    await setDoc(doc(db, "orders/other"), { businessId: "other-biz", userId: "eve", status: "CONFIRMED" });
    await setDoc(doc(db, "serviceRequests/s1"), { businessId: B, userId: "alice", technicianId: "tom", status: "ASSIGNED" });
    await setDoc(doc(db, "outbox/x"), { status: "PENDING" });
    await setDoc(doc(db, "settings/referral"), { enabled: true });
    await setDoc(doc(db, "notifications/n1"), { businessId: B, userId: "alice", read: false, title: "Hi" });
  });
});

const as = (uid: string, role: string, bid = B) => env.authenticatedContext(uid, { role, bid }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe("catalogue", () => {
  it("anyone can read active products but not inactive ones", async () => {
    await assertSucceeds(getDoc(doc(anon(), "products/p1")));
    await assertFails(getDoc(doc(anon(), "products/p2")));
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "products/p2")));
  });
  it("nobody can write products from a client, including admins", async () => {
    await assertFails(updateDoc(doc(as("admin1", "admin"), "products/p1"), { stock: 999 }));
    await assertFails(setDoc(doc(as("alice", "customer"), "products/p3"), { active: true }));
  });
});

describe("users", () => {
  it("a user reads only their own profile", async () => {
    await assertSucceeds(getDoc(doc(as("alice", "customer"), "users/alice")));
    await assertFails(getDoc(doc(as("alice", "customer"), "users/dave")));
  });
  it("a user cannot escalate their role or approve themselves as a dealer", async () => {
    await assertSucceeds(updateDoc(doc(as("alice", "customer"), "users/alice"), { fullName: "Alice K", phone: "9999999999" }));
    await assertFails(updateDoc(doc(as("alice", "customer"), "users/alice"), { role: "admin" }));
    await assertFails(updateDoc(doc(as("dave", "dealer"), "users/dave"), { "dealer.status": "APPROVED" }));
  });
  it("public sign-up cannot create a profile directly", async () => {
    await assertFails(setDoc(doc(as("mallory", "customer"), "users/mallory"), { role: "admin", businessId: B }));
  });
});

describe("orders", () => {
  it("customers see their own orders only", async () => {
    await assertSucceeds(getDoc(doc(as("alice", "customer"), "orders/o1")));
    await assertFails(getDoc(doc(as("alice", "customer"), "orders/o2")));
    await assertSucceeds(getDocs(query(collection(as("alice", "customer"), "orders"), where("userId", "==", "alice"), where("businessId", "==", B))));
  });
  it("customers cannot create or change orders client-side", async () => {
    await assertFails(setDoc(doc(as("alice", "customer"), "orders/o9"), { businessId: B, userId: "alice", total: 1 }));
    await assertFails(updateDoc(doc(as("alice", "customer"), "orders/o1"), { status: "DELIVERED" }));
  });
  it("admins read all orders in their tenant but not another tenant", async () => {
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "orders/o2")));
    await assertFails(getDoc(doc(as("admin1", "admin"), "orders/other")));
    await assertFails(updateDoc(doc(as("admin1", "admin"), "orders/o2"), { status: "SHIPPED" }));
  });
});

describe("service requests", () => {
  it("owner, assigned technician and admin can read; others cannot", async () => {
    await assertSucceeds(getDoc(doc(as("alice", "customer"), "serviceRequests/s1")));
    await assertSucceeds(getDoc(doc(as("tom", "technician"), "serviceRequests/s1")));
    await assertFails(getDoc(doc(as("tina", "technician"), "serviceRequests/s1")));
    await assertSucceeds(getDoc(doc(as("admin1", "admin"), "serviceRequests/s1")));
  });
});

describe("internals and inbox", () => {
  it("outbox is never client-readable", async () => {
    await assertFails(getDoc(doc(as("admin1", "admin"), "outbox/x")));
  });
  it("users can only mark their own notifications read", async () => {
    await assertSucceeds(updateDoc(doc(as("alice", "customer"), "notifications/n1"), { read: true }));
    await assertFails(updateDoc(doc(as("alice", "customer"), "notifications/n1"), { title: "spoof" }));
    await assertFails(updateDoc(doc(as("bob", "customer"), "notifications/n1"), { read: true }));
  });
  it("referral policy is readable when signed in", async () => {
    await assertSucceeds(getDoc(doc(as("alice", "customer"), "settings/referral")));
    await assertFails(getDoc(doc(anon(), "settings/referral")));
  });
});
