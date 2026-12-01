import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { markShared } from "@/server/services/growth";
import { audit } from "@/server/audit";

const Input = z.object({ platform: z.enum(["instagram", "instagram_story", "whatsapp_status"]) });

/** The admin confirms a creative was posted by hand from the Android app (one-tap share). */
export const POST = route<{ id: string }>({ roles: ["admin"], rpm: 20 }, async ({ req, caller, params }) => {
  const { platform } = await body(req, Input);
  const r = await markShared(params.id, platform, caller.uid);
  await audit({ actorUid: caller.uid, actorRole: "admin", action: "social.shared_from_app", entity: "campaign", entityId: params.id, after: { platform, status: r.status } });
  return ok(r);
});
