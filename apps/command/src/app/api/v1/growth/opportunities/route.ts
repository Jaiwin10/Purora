import { ok, route } from "@/server/http";
import { marketingOpportunities } from "@/server/services/insights";

export const GET = route({ roles: ["admin"] }, async ({ req }) => ok(await marketingOpportunities(Number(req.nextUrl.searchParams.get("days") ?? 30) || 30)));
