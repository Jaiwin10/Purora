import { ok, route } from "@/server/http";
import { runDailyCampaign } from "@/server/services/growth";

export const maxDuration = 180;
/** Manually triggers today's automation. Same idempotent job as the cron: it never posts twice in a day. */
export const POST = route({ roles: ["admin"], rpm: 3 }, async ({ caller }) => ok(await runDailyCampaign("manual", caller.uid)));
