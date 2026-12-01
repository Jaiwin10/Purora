# Security

| Control | Implementation |
|---|---|
| Authentication | Firebase Auth. Every API call verifies the ID token with `verifyIdToken(token, checkRevoked=true)`. |
| Authorisation | Role and tenant come from the server-owned `users/{uid}` doc (mirrored to custom claims for rules). Route wrappers enforce roles and dealer approval (`apps/command/src/server/http.ts`). The UI hiding a button is never the control. |
| Role assignment | Public sign-up accepts only `customer`/`dealer` (zod literal); admins come from the seed, technicians only from `POST /admin/technicians`. Dealers start `PENDING_APPROVAL`. Suspending a dealer revokes their refresh tokens. |
| Firestore rules | Default deny. Clients read only their own records (or public catalogue); no client writes to orders, payments, stock, roles, campaigns or internals. Users may edit only name/phone/addresses/favourites and mark notifications read. Tested in `firebase/test/rules.test.ts`. |
| Tenant isolation | `businessId` on every document, checked against the `bid` claim in rules and in every service query. |
| Pricing integrity | Client-sent prices are ignored. Prices come from Firestore inside the checkout transaction via `@purora/domain` (tested). |
| Inventory integrity | Stock decrements and order creation share a transaction; overselling returns 409. Every change writes an inventory movement. |
| Payments | HMAC-SHA256 signature verification with timing-safe compare; amount fixed server-side when the Razorpay order is created; webhook signature + event de-duplication; idempotent `markPaid`. |
| Idempotency | Checkout keys, outbox ids, daily-campaign locks, Instagram container/media ids, WhatsApp job claims with leases. |
| Rate limiting | Per-user, per-route fixed window on every API route (per instance). |
| Input validation | zod schemas for every body; GSTIN, PIN, phone, dates validated; uploads re-encoded by `sharp` (strips metadata, caps size). |
| Secrets | Only in Vercel/EAS env vars, never in Git (`.gitignore` covers `.env*`, service-account JSON, `google-services.json`). Instagram's refreshed token lives in `secrets/*`, which rules deny to all clients. |
| WhatsApp Status | No server or gateway: the admin's phone hands the image to WhatsApp (Android intent with a temporary read grant). Only admins can record a Status as shared, and each confirmation is audited. |
| AI output | Marketing copy passes a deterministic claim guardrail; image models never render products, prices, text or the logo. |
| Audit | Admin actions on orders, dealers, inventory, products, service and settings write `auditLogs`. |
| Headers / CORS | `X-Frame-Options: DENY`, `nosniff`, strict referrer, permissions policy. API CORS is opt-in per origin (`CORS_ORIGINS`) and bearer-only. |
| Errors | Uniform error envelope; internal errors are logged server-side and never leak stack traces to clients. |

Known limits: rate limiting is per serverless instance (not global); the admin role isn't yet split into finer permissions (Track B).
