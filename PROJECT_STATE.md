# PROJECT_STATE

_Last updated: 2026-12-01 (IST morning). Califnco deadline: 2026-12-02 23:59 IST._

## Verified in this environment

| Check | Result |
|---|---|
| Domain unit tests (pricing, state machines, maintenance, referrals, claim guardrail, catalogue) | 22/22 pass |
| Firestore security-rules tests (emulator) | 12/12 pass |
| End-to-end API tests against emulators (order → admin → status, idempotency, oversell, price tampering, dealer approval and tier pricing, role escalation, Care, technician, cron and relay secrets, metrics, integration truthfulness) | 33/33 pass |
| Typecheck (domain, scripts, command, mobile) | clean |
| Lint (command) | 0 errors, 7 warnings (`<img>` for remote creatives) |
| Command production build (Next.js 16) | passes, 47 routes |
| Android JS bundle (Metro → Hermes) | builds |
| Mobile UI driven in a browser (Expo web preview) | sign-in → product → cart (server quote) → checkout → order placed → Firestore record + admin notification ✔; tabs, Care, referrals, order tracking, success animation render with live data |
| Command UI in a browser | login, overview metrics, live orders, order drawer + status workflow, Growth Studio cylinder, integrations ✔ |
| Daily automation (no external keys) | campaign selected deterministically, creative rendered (procedural background), idempotent re-run skipped, Instagram honestly `NOT_CONFIGURED`, WhatsApp job queued |
| WAHA | Real `devlikeapro/waha` 2026.10.1 (Core, WEBJS) run in Docker: `/api/{session}/status/image` confirmed in OpenAPI and in the engine source; the relay reported `SCAN_QR_CODE` honestly and failed the job after 3 attempts without claiming success |

## Module status

| Module | Status |
|---|---|
| Android app: intro (liquid reveal + camera zoom), auth, roles, Store, Dealer, cart, checkout, Razorpay WebView, COD, orders (live), lightbox/zoom, compare, favourites, Care Passport, service booking (photo, map, slots), technician jobs, referrals, notifications inbox, dark/light/system theme | **Implemented**, typechecked, bundled, browser-verified |
| Command: overview (defined metrics), orders, products, inventory, dealers, service desk, technicians, customers, Care Passports, Growth Studio, publishing, integrations, settings, audit log | **Implemented** and browser-verified |
| API + security rules + outbox notifications + audit | **Implemented** and tested |
| Razorpay test payments | **Implemented but not configured** (needs test keys) — signature logic unit-covered via API tests |
| Gemini copy | **Verified** with your key (gemini-3.6-flash, structured JSON, guardrail passed first try); automatic fallback across models |
| Image AI | **Verified**: Cloudflare Workers AI (FLUX.1 schnell, free) — generated the catalogue photos and a real daily-post background; Gemini images need billing (switchable via `IMAGE_PROVIDER`) |
| Product photos (58) | **Done** — generated with Cloudflare FLUX, reviewed one by one (4 regenerated to remove invented lettering), committed in `apps/command/public/products` |
| Cloudinary | **Implemented but not configured** — Firestore-hosted fallback works for creatives |
| Instagram daily publishing (+ token auto-refresh) | **Implemented but not configured** |
| WhatsApp Status (WAHA + relay) | **Implemented**; verified against real WAHA up to the point where a linked number is required |
| FCM push | **Implemented**; needs `google-services.json` + a device build |
| Email (Brevo) / SMS (TextBee) | **Implemented but not configured** |
| Vercel deployment | **Not deployed** (needs your Vercel account) |
| APK | **Not built** (needs your Expo account) |
| GitHub | **Pushed** to https://github.com/Jaiwin10/Purora (main) |
| Track B: Performance Intelligence trends, BI weekly AI reports, AquaGuide assistant, granular admin roles, tenant onboarding | **Not implemented** (designed for; listed in Command → Integrations) |

## Credentials / accounts still needed (see docs/SETUP.md)

Firebase project + service account + `google-services.json`, Vercel project, Expo account, Razorpay test keys, Cloudinary, Instagram professional account + Meta app token, Brevo, TextBee, and an always-on machine for WAHA.

## Known issues / notes

- Running `pnpm test:rules` against an already-running emulator clears its data (the rules tests call `clearFirestore`); re-run `pnpm seed` afterwards. CI runs them in isolated emulators.
- Rate limiting is per serverless instance.
- Expo web is used only as a development preview (`index.web.js` loads CanvasKit); the product is the Android app.

## Next steps (in order)

1. Firebase project → deploy rules/indexes → seed.
2. Vercel deploy → Integrations page all green for configured services.
3. EAS preview APK → install → record the demo (docs/DEMO.md).
4. Instagram + WAHA linking → first real daily post and Status.
