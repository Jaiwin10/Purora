import { applyPercent, type Paise } from "./money";
import type { DealerTier } from "./roles";

export interface PricedProduct {
  id: string;
  name: string;
  retailPrice: Paise;
  dealerPrice: Paise;
  discountPercent: number;
  dealerMinQty: number;
  stock: number;
  active: boolean;
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export type PricingMode = "retail" | "wholesale";

/** Extra percentage off the dealer price, by dealer tier. Configurable via systemSettings in Track B. */
export const DEALER_TIER_DISCOUNT: Record<DealerTier, number> = { STANDARD: 0, SILVER: 2, GOLD: 4 };

/** Volume discount on a single wholesale line, applied on top of the tier discount. */
export const VOLUME_BREAKS = [
  { minQty: 50, percent: 5 },
  { minQty: 20, percent: 3 },
] as const;

export const RETAIL_FREE_DELIVERY_FROM: Paise = 99900;
export const RETAIL_DELIVERY_FEE: Paise = 7900;
export const MAX_LINE_QTY = { retail: 10, wholesale: 500 } as const;

export function retailUnitPrice(p: PricedProduct): Paise {
  return applyPercent(p.retailPrice, p.discountPercent);
}

export function volumeDiscountPercent(quantity: number): number {
  return VOLUME_BREAKS.find((b) => quantity >= b.minQty)?.percent ?? 0;
}

export function wholesaleUnitPrice(p: PricedProduct, tier: DealerTier, quantity: number): Paise {
  return applyPercent(p.dealerPrice, DEALER_TIER_DISCOUNT[tier] + volumeDiscountPercent(quantity));
}

export interface QuoteLine {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: Paise;
  listUnitPrice: Paise;
  lineTotal: Paise;
}

export interface Quote {
  mode: PricingMode;
  lines: QuoteLine[];
  subtotal: Paise;
  savings: Paise;
  deliveryFee: Paise;
  total: Paise;
}

export class PricingError extends Error {
  constructor(
    public code: "PRODUCT_NOT_FOUND" | "INACTIVE" | "OUT_OF_STOCK" | "BELOW_MIN_QTY" | "INVALID_QTY" | "EMPTY_CART",
    message: string,
    public productId?: string,
  ) {
    super(message);
  }
}

/**
 * Server-authoritative quote. Clients may display their own estimate, but the order is
 * always created from this function's output using product data read inside a transaction.
 */
export function quote(
  lines: CartLine[],
  products: Map<string, PricedProduct>,
  mode: PricingMode,
  tier: DealerTier = "STANDARD",
): Quote {
  if (lines.length === 0) throw new PricingError("EMPTY_CART", "Cart is empty");
  const merged = new Map<string, number>();
  for (const l of lines) merged.set(l.productId, (merged.get(l.productId) ?? 0) + l.quantity);

  const out: QuoteLine[] = [];
  for (const [productId, quantity] of merged) {
    const p = products.get(productId);
    if (!p) throw new PricingError("PRODUCT_NOT_FOUND", `Unknown product ${productId}`, productId);
    if (!p.active) throw new PricingError("INACTIVE", `${p.name} is no longer available`, productId);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_LINE_QTY[mode])
      throw new PricingError("INVALID_QTY", `Invalid quantity for ${p.name}`, productId);
    if (mode === "wholesale" && quantity < p.dealerMinQty)
      throw new PricingError("BELOW_MIN_QTY", `${p.name} requires at least ${p.dealerMinQty} units`, productId);
    if (quantity > p.stock)
      throw new PricingError("OUT_OF_STOCK", `Only ${p.stock} of ${p.name} left in stock`, productId);

    const listUnitPrice = mode === "retail" ? p.retailPrice : p.dealerPrice;
    const unitPrice = mode === "retail" ? retailUnitPrice(p) : wholesaleUnitPrice(p, tier, quantity);
    out.push({ productId, name: p.name, quantity, unitPrice, listUnitPrice, lineTotal: unitPrice * quantity });
  }

  const subtotal = out.reduce((s, l) => s + l.lineTotal, 0);
  const savings = out.reduce((s, l) => s + (l.listUnitPrice - l.unitPrice) * l.quantity, 0);
  const deliveryFee = mode === "wholesale" || subtotal >= RETAIL_FREE_DELIVERY_FROM ? 0 : RETAIL_DELIVERY_FEE;
  return { mode, lines: out, subtotal, savings, deliveryFee, total: subtotal + deliveryFee };
}

/** Store credit may cover at most this share of the order subtotal. */
export const MAX_CREDIT_SHARE = 0.25;
export function creditApplicable(availablePaise: number, subtotal: number): number {
  return Math.max(0, Math.min(availablePaise, Math.floor((subtotal * MAX_CREDIT_SHARE) / 100) * 100));
}
