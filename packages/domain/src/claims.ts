import type { Product } from "./catalog-types";

export interface ClaimViolation {
  rule: string;
  match: string;
}

const BANNED: { rule: string; re: RegExp }[] = [
  { rule: "certification", re: /\b(certified|certification|iso\s?\d{3,5}|nsf|wqa|bis[-\s]?(approved|certified)|isi mark|fda[-\s]approved)\b/i },
  { rule: "health-claim", re: /\b(cures?|prevents?\s+(disease|illness|cancer|kidney)|boosts?\s+immunity|immunity|disease[-\s]?free|detox(es|ify)?|medical(ly)?|doctor[-\s]recommended|clinically)\b/i },
  { rule: "safety-guarantee", re: /\b(100\s?%\s?(safe|pure|germ[-\s]?free)|completely\s+safe|guaranteed\s+(safe|pure)|kills?\s+(99(\.9+)?\s?%|all)\b)/i },
  { rule: "tds-safety", re: /\btds\b[^.]{0,60}\b(safe|unsafe|healthy|harmful)\b/i },
  { rule: "superlative-claim", re: /\b(no\.?\s?1|number\s+one|best[-\s]selling|india'?s\s+(best|#1))\b/i },
];

/**
 * Deterministic guardrail for AI-generated marketing copy. Rejects certification, health and
 * safety claims, and any price/discount/warranty figure that does not match the catalogue.
 */
export function validateMarketingCopy(text: string, product: Product): ClaimViolation[] {
  const out: ClaimViolation[] = [];
  for (const b of BANNED) {
    const m = text.match(b.re);
    if (m) out.push({ rule: b.rule, match: m[0] });
  }

  const allowedPercents = new Set([product.discountPercent].filter((n) => n > 0));
  for (const m of text.matchAll(/(\d{1,2})\s?%\s?(off|discount|saving)/gi)) {
    if (!allowedPercents.has(Number(m[1]))) out.push({ rule: "discount-mismatch", match: m[0] });
  }

  const warrantyYears = product.warrantyMonths / 12;
  for (const m of text.matchAll(/(\d{1,2})[-\s]?(year|yr|month)s?\s+warranty/gi)) {
    const n = Number(m[1]);
    const months = /month/i.test(m[2]!) ? n : n * 12;
    if (months !== product.warrantyMonths) out.push({ rule: "warranty-mismatch", match: m[0] });
  }
  if (/lifetime\s+warranty/i.test(text)) out.push({ rule: "warranty-mismatch", match: "lifetime warranty" });
  void warrantyYears;

  const allowedPrices = new Set([product.retailPrice / 100, Math.round((product.retailPrice * (1 - product.discountPercent / 100)) / 100)]);
  for (const m of text.matchAll(/(?:₹|rs\.?|inr)\s?([\d,]{3,9})/gi)) {
    const value = Number(m[1]!.replace(/,/g, ""));
    if (!allowedPrices.has(value)) out.push({ rule: "price-mismatch", match: m[0] });
  }
  return out;
}
