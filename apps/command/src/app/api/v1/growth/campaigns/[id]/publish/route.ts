import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { prepareWhatsAppStatus, publishInstagram } from "@/server/services/growth";

export const maxDuration = 90;
const Input = z.object({ platform: z.enum(["instagram", "instagram_story", "whatsapp_status"]) });

export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 6 }, async ({ req, params }) => {
  const { platform } = await body(req, Input);
  if (platform === "whatsapp_status") return ok(await prepareWhatsAppStatus(params.id)); // shared from the Android app
  return ok(await publishInstagram(params.id, platform === "instagram_story" ? "story" : "feed"));
});
