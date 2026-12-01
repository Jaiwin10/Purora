import { CampaignGenerateSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { createCampaign } from "@/server/services/growth";

export const maxDuration = 120;

/** Generates a draft campaign: Gemini copy (validated), AI background, composed creatives. */
export const POST = route({ roles: ["admin"], rpm: 6 }, async ({ req, caller }) => {
  const i = await body(req, CampaignGenerateSchema);
  const c = await createCampaign({ productId: i.productId, platforms: [i.platform], objective: i.objective, tone: i.tone, language: i.language, audience: i.audience, source: "studio", actorUid: caller.uid });
  return ok(c, 201);
});
