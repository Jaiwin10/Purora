import { RegisterApplianceSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { registerAppliance } from "@/server/services/care";

export const POST = route({ rpm: 10, roles: ["customer", "dealer"] }, async ({ req, caller }) => ok(await registerAppliance(caller, await body(req, RegisterApplianceSchema)), 201));
