import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { createTechnician } from "@/server/services/accounts";

const Input = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  phone: z.string().trim().regex(/^\+?[0-9]{10,13}$/),
  password: z.string().min(8).max(64),
});

export const POST = route({ roles: ["admin"], rpm: 10 }, async ({ req, caller }) => ok(await createTechnician(caller.uid, await body(req, Input)), 201));
