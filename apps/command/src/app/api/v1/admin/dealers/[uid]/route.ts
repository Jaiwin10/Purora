import { after } from "next/server";
import { DealerDecisionSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { decideDealer } from "@/server/services/accounts";
import { dispatchOutbox } from "@/server/outbox";

export const POST = route<{ uid: string }>({ roles: ["admin"], rpm: 30 }, async ({ req, caller, params }) => {
  const { status, tier, reason } = await body(req, DealerDecisionSchema);
  await decideDealer(caller.uid, params.uid, status, tier, reason);
  after(() => dispatchOutbox().catch(() => undefined));
  return ok({ uid: params.uid, status, tier });
});
