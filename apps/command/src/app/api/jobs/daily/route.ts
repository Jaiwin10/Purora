import { ok, rawRoute, requireSecret } from "@/server/http";
import { env } from "@/server/env";
import { runDailyCampaign } from "@/server/services/growth";
import { sweepUnpaidOrders } from "@/server/services/orders";
import { maintenanceReminders } from "@/server/services/care";
import { dispatchOutbox } from "@/server/outbox";
import { refreshInstagramTokenIfDue } from "@/server/integrations/instagram";

export const maxDuration = 300;

/**
 * Daily job, called by Vercel Cron with `Authorization: Bearer $CRON_SECRET`.
 * Each step is independent so one failure doesn't block the others.
 */
export const GET = rawRoute(async ({ req }) => {
  requireSecret(req, env.cronSecret);
  const run = async <T,>(fn: () => Promise<T>) => {
    try { return { ok: true, result: await fn() }; } catch (e) { return { ok: false, error: (e as Error).message }; }
  };
  const sweep = await run(() => sweepUnpaidOrders());
  const igToken = await run(() => refreshInstagramTokenIfDue());
  const campaign = await run(() => runDailyCampaign("cron"));
  const reminders = await run(() => maintenanceReminders());
  const outbox = await run(() => dispatchOutbox(undefined, 100));
  return ok({ sweep, igToken, campaign, reminders, outbox });
});
