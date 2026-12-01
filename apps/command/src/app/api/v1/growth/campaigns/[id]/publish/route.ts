import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { publishInstagram, queueWhatsAppStatus } from "@/server/services/growth";

export const maxDuration = 90;
const Input = z.object({ platform: z.enum(["instagram", "whatsapp_status"]) });

export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 6 }, async ({ req, params }) => {
  const { platform } = await body(req, Input);
  return ok(platform === "instagram" ? await publishInstagram(params.id) : await queueWhatsAppStatus(params.id));
});
