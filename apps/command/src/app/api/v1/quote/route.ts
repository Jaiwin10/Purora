import { z } from "zod";
import { creditApplicable, quote, type PricedProduct } from "@purora/domain";
import { adminDb } from "@/server/firebase-admin";
import { body, ok, route } from "@/server/http";

const Input = z.object({ lines: z.array(z.object({ productId: z.string().min(1).max(128), quantity: z.number().int().min(1).max(500) })).min(1).max(60), useCredit: z.boolean().optional() });

/** Server-authoritative price preview for the cart (retail or wholesale based on the caller). */
export const POST = route({ rpm: 60, approvedDealer: true }, async ({ req, caller }) => {
  const { lines, useCredit } = await body(req, Input);
  const ids = [...new Set(lines.map((l) => l.productId))];
  const snaps = await adminDb().getAll(...ids.map((id) => adminDb().collection("products").doc(id)));
  const map = new Map<string, PricedProduct>(snaps.filter((s) => s.exists).map((s) => [s.id, { ...(s.data() as PricedProduct), id: s.id }]));
  const mode = caller.role === "dealer" ? "wholesale" : "retail";
  const q = quote(lines, map, mode, caller.dealerTier ?? "STANDARD");
  let credit = 0;
  if (mode === "retail" && useCredit) {
    const u = (await adminDb().collection("users").doc(caller.uid).get()).data();
    credit = creditApplicable(u?.referralCredit ?? 0, q.subtotal);
  }
  return ok({ ...q, creditApplied: credit, total: q.total - credit });
});
