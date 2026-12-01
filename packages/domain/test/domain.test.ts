import { describe, expect, it } from "vitest";
import {
  CATEGORIES, quote, PricingError, retailUnitPrice, wholesaleUnitPrice, canTransitionOrder, nextAdminStatuses,
  maintenanceSchedule, addMonths, warrantyStatus, referralCodeFor, normalizeReferralCode, checkAttribution, canonicalEmail,
  qualifies, validateMarketingCopy, canTransitionDealer, isSelfServiceRole, compatibleProducts, applyPercent, dedupeKey,
  availableServiceDates, canTransitionService, type PricedProduct, type ReferralPolicy,
} from "../src";
import { CATALOG } from "../src/catalog";

const map = new Map<string, PricedProduct>(CATALOG.map((p) => [p.id, p]));

describe("catalogue", () => {
  it("has at least 50 distinct products with unique ids, skus and names", () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(50);
    expect(new Set(CATALOG.map((p) => p.id)).size).toBe(CATALOG.length);
    expect(new Set(CATALOG.map((p) => p.sku)).size).toBe(CATALOG.length);
    expect(new Set(CATALOG.map((p) => p.name)).size).toBe(CATALOG.length);
  });
  it("covers every category and prices dealers below retail", () => {
    for (const c of CATEGORIES) expect(CATALOG.some((p) => p.category === c.id)).toBe(true);
    for (const p of CATALOG) {
      expect(p.dealerPrice).toBeLessThan(retailUnitPrice(p));
      expect(Number.isInteger(p.retailPrice)).toBe(true);
    }
  });
  it("links consumables to purifiers through platforms", () => {
    const aster = CATALOG.find((p) => p.id === "pur-ro-aster")!;
    const compat = compatibleProducts(aster, CATALOG).map((p) => p.id);
    expect(compat).toContain("pur-kit-classic");
    expect(compat).not.toContain("monsoon-kit-gravity");
  });
});

describe("pricing", () => {
  it("rounds discounts to whole rupees", () => {
    expect(applyPercent(1499000, 10)).toBe(1349100);
    expect(() => applyPercent(100, 95)).toThrow();
  });
  it("quotes retail with delivery fee below threshold", () => {
    const q = quote([{ productId: "pur-sed-10in", quantity: 2 }], map, "retail");
    expect(q.subtotal).toBe(49800);
    expect(q.deliveryFee).toBe(7900);
    expect(q.total).toBe(57700);
  });
  it("merges duplicate lines and gives free delivery above threshold", () => {
    const q = quote([{ productId: "pur-ro-aster", quantity: 1 }, { productId: "pur-ro-aster", quantity: 1 }], map, "retail");
    expect(q.lines).toHaveLength(1);
    expect(q.lines[0]!.quantity).toBe(2);
    expect(q.deliveryFee).toBe(0);
    expect(q.savings).toBe((1499000 - 1349100) * 2);
  });
  it("applies dealer tier + volume discounts and enforces minimum quantity", () => {
    const p = map.get("pur-cto-block")!;
    expect(wholesaleUnitPrice(p, "STANDARD", 20)).toBe(applyPercent(25000, 3));
    expect(wholesaleUnitPrice(p, "GOLD", 60)).toBe(applyPercent(25000, 9));
    expect(() => quote([{ productId: "pur-cto-block", quantity: 5 }], map, "wholesale")).toThrow(PricingError);
    const q = quote([{ productId: "pur-cto-block", quantity: 50 }], map, "wholesale", "SILVER");
    expect(q.deliveryFee).toBe(0);
    expect(q.lines[0]!.unitPrice).toBe(applyPercent(25000, 7));
  });
  it("rejects out-of-stock, unknown, inactive and invalid quantities", () => {
    const low = new Map(map);
    low.set("x", { ...map.get("pur-ro-aster")!, id: "x", stock: 1 });
    expect(() => quote([{ productId: "x", quantity: 2 }], low, "retail")).toThrow(/left in stock/);
    expect(() => quote([{ productId: "nope", quantity: 1 }], map, "retail")).toThrow(PricingError);
    low.set("y", { ...map.get("pur-ro-aster")!, id: "y", active: false });
    expect(() => quote([{ productId: "y", quantity: 1 }], low, "retail")).toThrow(/no longer available/);
    expect(() => quote([{ productId: "pur-ro-aster", quantity: 11 }], map, "retail")).toThrow(/Invalid quantity/);
    expect(() => quote([], map, "retail")).toThrow(/empty/);
  });
});

describe("order state machine", () => {
  it("lets admins move orders forward only", () => {
    expect(canTransitionOrder("CONFIRMED", "PROCESSING", "admin")).toBe(true);
    expect(canTransitionOrder("SHIPPED", "PROCESSING", "admin")).toBe(false);
    expect(canTransitionOrder("PENDING_PAYMENT", "CONFIRMED", "admin")).toBe(false);
    expect(canTransitionOrder("PENDING_PAYMENT", "CONFIRMED", "system")).toBe(true);
    expect(canTransitionOrder("SHIPPED", "CANCELLED", "customer")).toBe(false);
    expect(canTransitionOrder("CONFIRMED", "CANCELLED", "customer")).toBe(true);
    expect(nextAdminStatuses("CONFIRMED")).toEqual(["PROCESSING", "CANCELLED"]);
    expect(nextAdminStatuses("DELIVERED")).toEqual([]);
  });
  it("guards service and dealer transitions", () => {
    expect(canTransitionService("REQUESTED", "ASSIGNED")).toBe(true);
    expect(canTransitionService("COMPLETED", "IN_PROGRESS")).toBe(false);
    expect(canTransitionDealer("PENDING_APPROVAL", "APPROVED")).toBe(true);
    expect(canTransitionDealer("APPROVED", "PENDING_APPROVAL")).toBe(false);
  });
  it("never allows admin or technician at self-service sign-up", () => {
    expect(isSelfServiceRole("customer")).toBe(true);
    expect(isSelfServiceRole("dealer")).toBe(true);
    expect(isSelfServiceRole("admin")).toBe(false);
    expect(isSelfServiceRole("technician")).toBe(false);
  });
});

describe("care: maintenance and warranty", () => {
  it("adds months clamping to month end", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-08-15", 6)).toBe("2027-02-15");
  });
  it("computes overdue, due-soon and upcoming items", () => {
    const s = maintenanceSchedule(
      "2026-01-10",
      [{ label: "Pre-filters", intervalMonths: 6 }, { label: "UV lamp", intervalMonths: 12 }, { label: "RO membrane", intervalMonths: 24 }],
      {},
      "2026-12-20",
    );
    expect(s.map((x) => [x.label, x.status])).toEqual([
      ["Pre-filters", "OVERDUE"],
      ["UV lamp", "DUE_SOON"],
      ["RO membrane", "UPCOMING"],
    ]);
  });
  it("uses the last service date when present", () => {
    const s = maintenanceSchedule("2026-01-10", [{ label: "Pre-filters", intervalMonths: 6 }], { "Pre-filters": "2026-09-01" }, "2026-12-01");
    expect(s[0]).toEqual({ label: "Pre-filters", dueDate: "2027-03-01", status: "UPCOMING" });
  });
  it("reports warranty expiry", () => {
    expect(warrantyStatus("2025-12-20", 12, "2026-12-01")).toMatchObject({ active: true, expiringSoon: true, expiresOn: "2026-12-20" });
    expect(warrantyStatus("2024-01-01", 12, "2026-12-01").active).toBe(false);
  });
  it("offers bookable dates that skip Sundays", () => {
    const dates = availableServiceDates(new Date("2026-12-05T10:00:00Z"), 5);
    expect(dates).toHaveLength(5);
    expect(dates).not.toContain("2026-12-06");
  });
});

describe("referrals", () => {
  const policy: ReferralPolicy = { enabled: true, referrerRewardPaise: 20000, minQualifyingOrderPaise: 100000, maxRewardsPerReferrer: 2 };
  it("generates stable, valid codes", () => {
    const c = referralCodeFor("uid-123");
    expect(c).toBe(referralCodeFor("uid-123"));
    expect(c).not.toBe(referralCodeFor("uid-124"));
    expect(normalizeReferralCode(c.toLowerCase())).toBe(c);
    expect(normalizeReferralCode(c.slice(4))).toBe(c);
    expect(normalizeReferralCode("PUR-0O1IL0")).toBeNull();
  });
  it("blocks self, alias and repeat referrals", () => {
    const base = { policy, refereeUid: "b", refereeRole: "customer", refereeAlreadyReferred: false, referrerUid: "a", refereeEmail: "b@x.com", referrerEmail: "a@x.com" };
    expect(checkAttribution(base)).toEqual({ ok: true });
    expect(checkAttribution({ ...base, referrerUid: "b" })).toEqual({ ok: false, reason: "SELF_REFERRAL" });
    expect(checkAttribution({ ...base, refereeEmail: "j.doe+1@gmail.com", referrerEmail: "jdoe@gmail.com" })).toEqual({ ok: false, reason: "SELF_REFERRAL" });
    expect(checkAttribution({ ...base, refereeAlreadyReferred: true })).toEqual({ ok: false, reason: "ALREADY_ATTRIBUTED" });
    expect(checkAttribution({ ...base, referrerUid: null })).toEqual({ ok: false, reason: "UNKNOWN_CODE" });
    expect(checkAttribution({ ...base, refereeRole: "dealer" })).toEqual({ ok: false, reason: "NOT_CUSTOMER" });
    expect(checkAttribution({ ...base, policy: { ...policy, enabled: false } })).toEqual({ ok: false, reason: "PROGRAMME_DISABLED" });
    expect(canonicalEmail("A.B+promo@GoogleMail.com")).toBe("ab@gmail.com");
  });
  it("qualifies only above the minimum and below the cap", () => {
    expect(qualifies(policy, 150000, 0)).toBe(true);
    expect(qualifies(policy, 50000, 0)).toBe(false);
    expect(qualifies(policy, 150000, 2)).toBe(false);
  });
});

describe("marketing claim guardrail", () => {
  const aster = CATALOG.find((p) => p.id === "pur-ro-aster")!;
  it("passes grounded copy", () => {
    expect(validateMarketingCopy("Aster RO 7L — 7 L tank, 15 L/hour, 10% off at ₹13,491. 1 year warranty.", aster)).toEqual([]);
  });
  it("rejects certification, health, TDS-safety and mismatched numbers", () => {
    const rules = validateMarketingCopy(
      "BIS certified! Boosts immunity, 100% safe water. Low TDS means safe water. 25% off, 5 year warranty, now ₹9,999",
      aster,
    ).map((v) => v.rule);
    expect(rules).toEqual(expect.arrayContaining(["certification", "health-claim", "safety-guarantee", "tds-safety", "discount-mismatch", "warranty-mismatch", "price-mismatch"]));
  });
});

describe("events", () => {
  it("builds deterministic dedupe keys", () => {
    expect(dedupeKey("ORDER_SHIPPED", "ord/1", "uid")).toBe("ORDER_SHIPPED__ord_1__uid");
  });
});
