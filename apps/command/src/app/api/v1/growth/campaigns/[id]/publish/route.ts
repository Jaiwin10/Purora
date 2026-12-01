import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { publishInstagram, queueWhatsAppStatus } from "@/server/services/growth";

export const maxDuration = 90;
const Input = z.object({ platform: z.enum(["instagram", "instagram_story", "whatsapp_status"]) });

export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 6 }, async ({ req, params }) => {
  const { platform } = await body(req, Input);
  if (platform === "whatsapp_status") return ok(await queueWhatsAppStatus(params.id));
  return ok(await publishInstagram(params.id, platform === "instagram_story" ? "story" : "feed"));
});
