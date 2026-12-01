<p align="center"><img src="brand/derived/purora-tile-192.png" width="96" alt="PURORA" /></p>

# PURORA

**The operating system for water purification businesses.** One platform for retail and wholesale commerce, payments, inventory, purifier care and service, and an automated marketing engine.

| Experience | What it is |
|---|---|
| **PURORA Store** (Android) | Catalogue of 58 products, search, filters, compare, lightbox zoom, cart priced by the server, Razorpay checkout or pay-on-delivery, live order tracking, favourites, referrals, dark mode |
| **PURORA Dealer** (same app, dealer role) | Apply → admin approval → tiered wholesale prices with volume breaks, minimum quantities, bulk orders, reorder |
| **PURORA Care** (same app) | Care Passport per appliance: warranty, maintenance schedule, service booking with photo and map address, technician job flow |
| **PURORA Command** (web, Vercel) | Live orders, dealer approvals, service desk, inventory, products, customers, Care Passports, audit log, integration status |
| **PURORA Growth** (in Command) | Opportunity carousel from real data, AI campaign builder with a claim guardrail, creative editor, daily Instagram post and WhatsApp Status |

## Start here

- **Run it locally with no accounts:** `pnpm bootstrap` (Firebase emulators, demo data, Command on :3000).
- **Connect real services and deploy:** [docs/SETUP.md](docs/SETUP.md)
- **Record the Califnco demo:** [docs/DEMO.md](docs/DEMO.md)
- How it's built: [ARCHITECTURE](docs/ARCHITECTURE.md) · [API](docs/API.md) · [SECURITY](docs/SECURITY.md) · [WhatsApp/WAHA](docs/WHATSAPP.md) · [Product strategy](docs/STRATEGY.md)
- Current status, honestly: [PROJECT_STATE.md](PROJECT_STATE.md)

## Stack

React Native (Expo SDK 58, Expo Router, Reanimated 4, Gesture Handler 3, Skia) · Next.js 16 on Vercel · Firebase Auth, Firestore and FCM (Spark plan, no Cloud Functions) · Razorpay (test) · Gemini (text + image) · Cloudinary · Instagram API with Instagram Login · WAHA (Docker) · Brevo · TextBee · OpenStreetMap/Nominatim · TypeScript throughout, shared domain package.

## Repository

```
apps/mobile        Android app (Expo)
apps/command       Admin web app + API (Next.js)
packages/domain    Business rules, contracts, catalogue (unit-tested)
firebase/          Security rules, indexes, rules tests
infra/waha         WAHA + relay (Docker Compose)
scripts/           Seed, image generation, end-to-end API tests
brand/             Official logo (original, untouched) and derived sizes
```

## Tests

```bash
pnpm --filter @purora/domain test     # 22 unit tests: pricing, state machines, maintenance, referrals, claim guardrail
```

```bash
pnpm test:rules                       # 12 Firestore security-rule tests (emulator)
```

```bash
pnpm --filter @purora/scripts e2e     # 33 end-to-end API checks (needs emulators + Command running)
```

CI (`.github/workflows/ci.yml`) runs all of these plus typecheck, lint, the production build and an Android bundle.
