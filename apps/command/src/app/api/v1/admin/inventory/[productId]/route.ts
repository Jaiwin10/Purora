import { InventoryAdjustSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { adjustInventory } from "@/server/services/catalog-admin";

export const POST = route<{ productId: string }>({ roles: ["admin"], rpm: 60 }, async ({ req, caller, params }) =>
  ok(await adjustInventory(caller.uid, params.productId, await body(req, InventoryAdjustSchema))));
