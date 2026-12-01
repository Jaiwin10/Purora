import { RegisterProfileSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { registerProfile } from "@/server/services/accounts";

/** Completes sign-up after Firebase Auth account creation. Assigns role server-side. */
export const POST = route({ rpm: 10 }, async ({ req, caller }) => {
  const input = await body(req, RegisterProfileSchema);
  return ok(await registerProfile(caller.uid, caller.email, input), 201);
});
