import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { approveCampaign, updateCampaignCopy } from "@/server/services/growth";

const Patch = z.object({
  headline: z.string().trim().min(4).max(70).optional(),
  subline: z.string().trim().min(4).max(130).optional(),
  caption: z.string().trim().min(20).max(1500).optional(),
  hashtags: z.array(z.string().trim().max(40)).max(15).optional(),
  cta: z.string().trim().min(2).max(30).optional(),
  approve: z.boolean().optional(),
});

export const PATCH = route<{ id: string }>({ roles: ["admin"], rpm: 30 }, async ({ req, caller, params }) => {
  const { approve, ...copy } = await body(req, Patch);
  const updated = Object.keys(copy).length ? await updateCampaignCopy(params.id, copy, caller.uid) : null;
  if (approve) await approveCampaign(params.id, caller.uid);
  return ok({ copy: updated, approved: !!approve });
});
