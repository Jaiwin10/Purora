import { ok, route } from "@/server/http";
import { businessMetrics } from "@/server/services/insights";

export const GET = route({ roles: ["admin"], rpm: 30 }, async ({ req }) => {
  const days = Math.min(365, Math.max(1, Number(req.nextUrl.searchParams.get("days") ?? 30) || 30));
  return ok(await businessMetrics(days));
});
