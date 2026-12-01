import { ok, route } from "@/server/http";
import { listIntegrations } from "@/server/integrations/registry";

export const GET = route({ roles: ["admin"] }, async () => ok(await listIntegrations()));
