# Architecture

## Shape

```
apps/mobile   Expo SDK 58 · React Native 0.88 · Expo Router · Reanimated 4 · Gesture Handler 3 · Skia 2
              PURORA Store / Dealer / Care / technician jobs, one Android app, role-aware
apps/command  Next.js 16 on Vercel
              ├─ PURORA Command (admin web app, realtime Firestore listeners)
              └─ PURORA API  /api/v1/* (route handlers + Firebase Admin SDK) and /api/jobs/daily (Vercel Cron)
packages/domain  Shared TypeScript business rules: pricing, order/service/dealer state machines,
                 maintenance + warranty maths, referral rules, marketing-claim guardrail, zod API contracts,
                 the 58-product catalogue. Unit-tested; used by the API, Command and the app.
firebase/     firestore.rules, firestore.indexes.json, rules tests (emulator)
scripts/      seed, product-image generation, Cloudinary upload, end-to-end API tests
```

### Why the API lives in Next.js

The Firebase Spark plan has no Cloud Functions. The Command app already runs on Vercel, so its route handlers are the protected backend: they verify Firebase ID tokens, load the caller's role from the server-owned profile, and use the Admin SDK inside Firestore transactions. One deployment, one set of secrets.

### Read path vs. write path

- **Reads** go directly from the clients to Firestore where security rules allow it: a customer's own orders, the active catalogue, admin dashboards. Listeners make the app ↔ Command ↔ Firestore sync immediate.
- **Every privileged write goes through the API**: orders, payments, stock, roles, dealer status, service assignment, campaigns. The rules deny these writes to all clients, admins included (`firebase/test/rules.test.ts` checks this).

### The order transaction

`POST /api/v1/checkout`, in one Firestore transaction:

1. Idempotency check on `(uid, idempotencyKey)`, so a double tap returns the same order.
2. Read the products and price them server-side with `@purora/domain` `quote()` (retail, or wholesale with the dealer's tier and volume breaks).
3. Decrement stock and write an `inventoryMovements` record per line. Oversell is impossible because reads and writes are in the same transaction.
4. Write the order with its status history, plus outbox and inbox notification records.

Online payment then creates a Razorpay order for the server-computed amount. `POST /payments/verify` checks the HMAC signature. The Razorpay webhook is a signature-verified backstop. Both paths go through `markPaid()`, which is idempotent per payment. Unpaid orders release their stock after 30 minutes (daily sweep, plus on gateway failure).

### Notifications (outbox)

Business transactions write `outbox/{event__entity__recipient}` and `notifications/{same id}` (the in-app inbox) atomically. Delivery runs afterwards: immediately via Next's `after()`, with the daily cron and the "Retry failed notifications" button as backstops. Each outbox message tracks push, email and SMS separately. Dead FCM tokens are pruned. A failing provider can't roll back an order, and the deterministic id prevents duplicates.

### Daily marketing automation

`/api/jobs/daily` (Vercel Cron, 10:00 IST) runs `runDailyCampaign()`:

1. Takes a lock at `jobs/daily-campaign-<IST date>`, so repeated triggers never post twice. A failed run can retry up to 4 times and resumes with the same campaign.
2. Picks the product deterministically: active, above its low-stock threshold, marketable, not promoted in 14 days, featured first. The reason is stored on the campaign.
3. Gemini writes structured JSON copy from the product's catalogue facts. `validateMarketingCopy()` rejects certifications, health claims, TDS-safety claims, superlatives, and any price, discount or warranty that doesn't match the catalogue. It retries once with the violations; if that fails, a deterministic catalogue template is used and labelled.
4. Gemini image paints **only the background**. The catalogue product photo is composited unaltered, and all text, including the price, is rendered by PURORA (`sharp` + `opentype.js`), never by the image model. The official logo tile is placed as-is.
5. Uploads to Cloudinary (or serves from Firestore if Cloudinary isn't configured).
6. Instagram: create container → poll until `FINISHED` → `media_publish`. Container and media ids are stored first, so retries resume and never create a second post.
7. Prepares the 9:16 version as today's WhatsApp Status (READY) and notifies admins; the Android app posts it in one tap (Studio → WhatsApp Status) and the admin confirms (SHARED). See [WHATSAPP.md](WHATSAPP.md).

### Why not n8n

The assignment suggests n8n or Make. PURORA's scheduler is Vercel Cron calling one protected, idempotent endpoint, with the job state in Firestore. That keeps the workflow in typed, tested code next to the catalogue it validates against, needs no always-on n8n server for Instagram, and makes Growth Studio's "Run today's automation" button run exactly the same code. The only piece that must run on your own machine is WAHA, and the relay beside it is the scheduler-independent bridge.

## Data model (Firestore)

All documents carry `businessId` (tenant). Rules compare it with the caller's `bid` custom claim.

| Collection | Key fields | Who writes |
|---|---|---|
| `users/{uid}` | role, fullName, phone, addresses[≤5], favourites, referralCode, referralCredit, fcmTokens, dealer{status, tier, businessName, gstin, city} | API; user may edit name/phone/addresses/favourites only |
| `products/{id}` | sku, name, brand, category, platform, fits[], prices (paise), discountPercent, dealerMinQty, stock, lowStockThreshold, warrantyMonths, maintenance[], specs, sizing | API (admin) |
| `orders/{id}` | number, userId, channel, lines[], subtotal, deliveryFee, creditApplied, total, address, paymentMethod/Status, status, statusHistory[], razorpayOrderId | API |
| `payments/{razorpayOrderId}` | orderId, amount, status, paymentId, verifiedVia | API |
| `inventoryMovements/{id}` | productId, delta, before, after, reason, orderId/serviceId, actorUid | API |
| `registrations/{id}` | Care Passport: productId, serial, purchasedOn, installedOn, warrantyExpiresOn, maintenance[], lastServiced{label: date}, serviceCount | API |
| `serviceRequests/{id}` | ticket, type, description, date, window, address, photoUrl, status, technicianId, notes[], partsUsed[], history[] | API |
| `referrals/{refereeUid}`, `referralLedger/{id}`, `referralCodes/{code}` | attribution, status, reward; credit ledger; code → uid | API |
| `campaigns/{id}` (+ `assets/*`) | product, copy, copySource, guardrail, creative{feedUrl, statusUrl, backgroundSource}, versions[], status | API |
| `socialPosts/{campaignId_platform}` | platform (instagram, instagram_story, whatsapp_status), status, containerId, mediaId, permalink, attempts, method, sharedBy, error | API |
| `outbox/{key}`, `notifications/{key}` | multi-channel delivery state; in-app inbox | API (user may mark read) |
| `jobs/{name-date}`, `integrationStatus/{name}`, `auditLogs/{id}`, `settings/{referral,store}`, `secrets/*`, `idempotency/*` | operational | API |

Money is integer **paise** everywhere.

## Multi-tenant readiness

`businessId` on every record, the `bid` claim in tokens, and tenant checks in every rule and service give the isolation layer. The rules tests show an admin of one business can't read another's orders. Self-serve business onboarding, per-tenant branding and finer admin roles are Track B (see Integrations → Planned modules).

## Signature interactions

| Effect | Where | Implementation |
|---|---|---|
| Liquid reveal | App intro | Skia: finger trail → blur + alpha-threshold metaball mask over a light field |
| Camera zoom into the logo | App intro | Uniform scale of the exact logo image + circular portal from the droplet. The logo is never warped. |
| Hyperspace | Order confirmed | Skia streak field that decelerates |
| Cylinder carousel | Growth Studio (opportunities, product picker) | CSS 3D `rotateY · translateZ`, drag inertia, snap, keyboard |
| Clip-path reveals | Command pages, drawers, creatives | CSS `clip-path: inset()` keyframes |
| Living background | Every screen | Slow radial light fields (Skia on mobile, CSS gradients on web). Paused when backgrounded; static with reduced motion. |
