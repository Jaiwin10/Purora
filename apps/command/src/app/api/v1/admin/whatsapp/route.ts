import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { requestPairing, unlinkWhatsApp } from "@/server/services/whatsapp";
import { audit } from "@/server/audit";

const Input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pair"), phoneNumber: z.string().trim().min(10).max(20) }),
  z.object({ action: z.literal("unlink") }),
]);

/** Link the secondary WhatsApp number with a pairing code, or unlink it. Progress is in integrationStatus/whatsapp. */
export const POST = route({ roles: ["admin"], rpm: 6 }, async ({ req, caller }) => {
  const input = await body(req, Input);
  const result = input.action === "pair" ? await requestPairing(input.phoneNumber, caller.uid) : await unlinkWhatsApp(caller.uid);
  await audit({ actorUid: caller.uid, actorRole: "admin", action: input.action === "pair" ? "whatsapp.pairing_requested" : "whatsapp.unlink_requested", entity: "integration", entityId: "whatsapp", after: { phoneMasked: "phoneMasked" in result ? result.phoneMasked : null } });
  return ok(result);
});
