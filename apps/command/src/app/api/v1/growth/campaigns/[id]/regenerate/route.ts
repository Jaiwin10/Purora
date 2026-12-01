import { ok, route } from "@/server/http";
import { regenerateCreative } from "@/server/services/growth";

export const maxDuration = 120;
export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 6 }, async ({ params }) => ok(await regenerateCreative(params.id)));
