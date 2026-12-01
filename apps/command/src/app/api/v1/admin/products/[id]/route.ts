import { ProductUpdateSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { updateProduct } from "@/server/services/catalog-admin";

export const PATCH = route<{ id: string }>({ roles: ["admin"], rpm: 60 }, async ({ req, caller, params }) =>
  ok(await updateProduct(caller.uid, params.id, await body(req, ProductUpdateSchema))));
