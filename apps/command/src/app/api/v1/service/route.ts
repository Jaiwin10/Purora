import { after } from "next/server";
import { ServiceBookingSchema } from "@purora/domain";
import { body, ok, route } from "@/server/http";
import { bookService } from "@/server/services/care";
import { dispatchOutbox } from "@/server/outbox";

export const POST = route({ rpm: 6, roles: ["customer", "dealer"] }, async ({ req, caller }) => {
  const r = await bookService(caller, await body(req, ServiceBookingSchema));
  after(() => dispatchOutbox().catch(() => undefined));
  return ok(r, 201);
});
