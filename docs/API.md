# PURORA API

Base URL: your Command deployment, e.g. `https://purora.vercel.app`. Contracts (zod schemas) live in `packages/domain/src/schemas.ts`.

- **Auth:** `Authorization: Bearer <Firebase ID token>` unless noted. Roles come from the server-owned profile, never from the request.
- **Responses:** `{ ok: true, data }` or `{ ok: false, error: { code, message, details? } }`.
- **Status codes:** 401 not signed in · 403 role/approval · 404 · 409 business rule (stock, state transition, min qty) · 422 validation · 429 rate limit · 502/503 provider unavailable or not configured.

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/v1/auth/register` | signed-in (no profile) | Complete sign-up. `role` ∈ customer/dealer only; dealers start `PENDING_APPROVAL`; optional referral code. Idempotent. |
| `GET /api/v1/me` · `PATCH /api/v1/me` | user | Profile + referral policy; update name/phone/addresses. |
| `POST/DELETE /api/v1/me/push-token` | user | Register/remove an FCM device token (max 5). |
| `POST /api/v1/quote` | customer, approved dealer | Server price for a cart (retail or tiered wholesale, delivery, credit). |
| `POST /api/v1/checkout` | customer, approved dealer | Create order in a transaction (price, stock, idempotency). COD → confirmed; Razorpay → returns `razorpay{keyId, orderId, amount}`. |
| `POST /api/v1/payments/verify` | order owner | Verify Razorpay signature, confirm order. Idempotent. |
| `POST /api/v1/payments/webhook` | Razorpay (HMAC) | `payment.captured` / `payment.failed` backstop. De-duplicated by event id. |
| `POST /api/v1/orders/{id}/cancel` | order owner | Allowed only before packing; restores stock and credit; refunds if paid. |
| `POST /api/v1/care/registrations` | customer, dealer | Create a Care Passport for a purifier/dispenser/pump. |
| `POST /api/v1/service` | customer, dealer | Book a service (future date, slot, address, optional photo URL). |
| `PATCH /api/v1/service/{id}` | admin (assign/cancel), assigned technician (start/complete with notes and parts), owner (cancel) | Service state machine; parts decrement stock; completion updates the Passport. |
| `POST /api/v1/uploads` | signed-in | Re-encode a photo (base64) and store it on Cloudinary. 503 if not configured. |
| `GET /api/v1/geocode?q=` · `?lat=&lng=` | signed-in | OpenStreetMap Nominatim search/reverse (cached, ≤1 req/s). |
| `PATCH /api/v1/admin/orders/{id}` | admin | Move order status (forward-only state machine), tracking number, note. |
| `POST /api/v1/admin/dealers/{uid}` | admin | Approve / reject / suspend / reactivate, set tier. Audit logged. |
| `POST /api/v1/admin/inventory/{productId}` | admin | Stock adjustment with reason. |
| `PATCH /api/v1/admin/products/{id}` | admin | Prices, discount, threshold, active, featured. |
| `POST /api/v1/admin/technicians` | admin | Create a technician account (the only way to get that role). |
| `GET /api/v1/admin/metrics?days=` | admin | Revenue, orders, AOV, repeat buyers, dealer share, low stock, daily series, with definitions. |
| `GET /api/v1/admin/integrations` · `POST …/{name}/test` | admin | Truthful integration status; live connection tests. |
| `POST /api/v1/admin/outbox/retry` | admin | Re-queue failed notifications and dispatch. |
| `GET/PUT /api/v1/admin/settings/referral` | admin | Referral policy. |
| `POST /api/v1/growth/campaigns` | admin | Generate a draft (Gemini copy + guardrail + creative). |
| `PATCH /api/v1/growth/campaigns/{id}` | admin | Edit copy (re-validated) and/or approve. |
| `POST /api/v1/growth/campaigns/{id}/regenerate` | admin | New creative version. |
| `POST /api/v1/growth/campaigns/{id}/publish` | admin | `{platform: instagram \| instagram_story \| whatsapp_status}`. |
| `GET · POST · DELETE /api/v1/admin/instagram` | admin | Connection state (never the token) · connect with `{accessToken}` (verified with Instagram, stored server-side) · disconnect. |
| `POST /api/v1/admin/whatsapp` | admin | `{action: "pair", phoneNumber}` requests a pairing code via the relay · `{action: "unlink"}`. Progress is live in `integrationStatus/whatsapp.pairing`. |
| `GET /api/v1/growth/opportunities` | admin | Rule-based opportunities with evidence and limitations. |
| `POST /api/v1/growth/run-daily` | admin | Run today's automation now (same idempotent job as the cron). |
| `POST /api/v1/growth/posts/{id}/retry` | admin | Retry a failed post. |
| `GET /api/v1/relay/whatsapp/next` · `POST …/result` · `POST …/heartbeat` · `POST …/pairing` | relay (Bearer `WHATSAPP_RELAY_SECRET`) | WAHA relay protocol. The heartbeat response carries work (`pairing`, `command`) and `pollSeconds`. |
| `GET /api/v1/public/creatives/{id}/{asset}` | public | Creative image when Cloudinary isn't configured. |
| `GET /api/jobs/daily` | Vercel Cron (Bearer `CRON_SECRET`) | Sweep unpaid orders, refresh Instagram token, daily campaign, maintenance reminders, outbox. |
| `GET /api/health` | public | Liveness and which integrations are configured (booleans only). |
