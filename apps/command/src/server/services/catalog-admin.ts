import "server-only";
import { FieldValue } from "firebase-admin/firestore";
import type { z } from "zod";
import type { InventoryAdjustSchema, ProductUpdateSchema } from "@purora/domain";
import { adminDb } from "../firebase-admin";
import { env } from "../env";
import { ApiError } from "../http";
import { audit } from "../audit";
import { moveStock } from "./orders";

export async function adjustInventory(adminUid: string, productId: string, input: z.infer<typeof InventoryAdjustSchema>) {
  const db = adminDb();
  const ref = db.collection("products").doc(productId);
  return db.runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data();
    if (!p || p.businessId !== env.businessId) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const next = moveStock(tx, ref, p as any, input.delta, input.reason, { actorUid: adminUid, note: input.note });
    audit({ actorUid: adminUid, actorRole: "admin", action: "inventory.adjust", entity: "products", entityId: productId, before: { stock: p.stock }, after: { stock: next }, note: `${input.reason}${input.note ? `: ${input.note}` : ""}` }, tx);
    return { stock: next };
  });
}

export async function updateProduct(adminUid: string, productId: string, input: z.infer<typeof ProductUpdateSchema>) {
  const db = adminDb();
  const ref = db.collection("products").doc(productId);
  return db.runTransaction(async (tx) => {
    const p = (await tx.get(ref)).data();
    if (!p || p.businessId !== env.businessId) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
    const next = { ...p, ...input } as { dealerPrice: number; retailPrice: number };
    if (next.dealerPrice >= next.retailPrice) throw new ApiError(422, "VALIDATION_FAILED", "Dealer price must be below the retail price.");
    tx.update(ref, { ...input, updatedAt: FieldValue.serverTimestamp() });
    const before = Object.fromEntries(Object.keys(input).map((k) => [k, p[k]]));
    audit({ actorUid: adminUid, actorRole: "admin", action: "product.update", entity: "products", entityId: productId, before, after: input }, tx);
    return { id: productId };
  });
}
