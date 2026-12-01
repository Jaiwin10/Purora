import { z } from "zod";
import { body, ok, route, ApiError } from "@/server/http";
import { connectInstagram, disconnectInstagram, instagramCreds } from "@/server/integrations/instagram";
import { audit } from "@/server/audit";

/** Connection state only — the token itself never leaves the server. */
export const GET = route({ roles: ["admin"], rpm: 30 }, async () => {
  const c = await instagramCreds();
  return ok({ connected: !!c, username: c?.username ?? null, source: c?.source ?? null });
});

const Input = z.object({ accessToken: z.string().trim().min(40).max(1000).regex(/^[A-Za-z0-9_\-.|]+$/, "That doesn't look like an Instagram access token.") });

/** Verifies a pasted Instagram access token with Instagram and stores it server-side. */
export const POST = route({ roles: ["admin"], rpm: 6 }, async ({ req, caller }) => {
  const { accessToken } = await body(req, Input);
  try {
    const r = await connectInstagram(accessToken, caller.uid);
    await audit({ actorUid: caller.uid, actorRole: "admin", action: "instagram.connected", entity: "integration", entityId: "instagram", after: r });
    return ok(r);
  } catch (e) {
    throw new ApiError(422, "INSTAGRAM_TOKEN_REJECTED", (e as Error).message);
  }
});

export const DELETE = route({ roles: ["admin"], rpm: 6 }, async ({ caller }) => {
  await disconnectInstagram();
  await audit({ actorUid: caller.uid, actorRole: "admin", action: "instagram.disconnected", entity: "integration", entityId: "instagram" });
  return ok({ connected: false });
});
