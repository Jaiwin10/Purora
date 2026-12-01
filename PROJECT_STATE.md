# PROJECT_STATE

_Last updated: 2026-12-01. Califnco deadline: 2026-12-02 23:59 IST._

## Verified in this environment

| Check | Result |
|---|---|
| Domain unit tests (pricing, state machines, maintenance, referrals, claim guardrail, catalogue) | 22/22 pass |
| Firestore security-rules tests (emulator) | 12/12 pass |
| End-to-end API tests against emulators (order → admin → status, idempotency, oversell, price tampering, dealer approval and tier pricing, role escalation, Care, technician, cron and relay secrets, metrics, integration truthfulness, WhatsApp pairing hand-off, Instagram connect) | 42/42 pass |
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
| Instagram daily post + Story (+ token auto-refresh) | **Implemented**; connect from the Android Studio tab or the website by pasting a token (verified with Instagram, stored server-side). Not connected yet |
| WhatsApp Status (WAHA GOWS + relay on Oracle Cloud Always Free) | **Implemented**: one-file Oracle setup (`infra/waha/oracle`), pairing-code linking from the app, self-healing relay. Verified against real WAHA up to the point where a linked number is required; VM not created yet |
| FCM push | **Implemented**; needs `google-services.json` + a device build |
| Email (Brevo) / SMS (TextBee) | **Implemented but not configured** |
| Vercel deployment | **Live** at https://purora.vercel.app |
| APK | **Built with EAS** (preview profile); admin accounts get the Studio tab |
| GitHub | **Pushed** to https://github.com/Jaiwin10/Purora (main) |
| Track B: Performance Intelligence trends, BI weekly AI reports, AquaGuide assistant, granular admin roles, tenant onboarding | **Not implemented** (designed for; listed in Command → Integrations) |

## Credentials / accounts still needed (see docs/SETUP.md)

Razorpay test keys, Cloudinary, Instagram Business account + Meta app token (pasted in Studio), Oracle Cloud account (one VM from `purora-oracle-setup.sh`), Brevo, TextBee.

## Known issues / notes

- Running `pnpm test:rules` against an already-running emulator clears its data (the rules tests call `clearFirestore`); re-run `pnpm seed` afterwards. CI runs them in isolated emulators.
- Rate limiting is per serverless instance.
- Expo web is used only as a development preview (`index.web.js` loads CanvasKit); the product is the Android app.

## Next steps (in order)

1. Oracle VM from `purora-oracle-setup.sh` → Studio shows "No number linked" → pairing code → linked.
2. Instagram token → Studio → Connect → first post + Story.
3. Record the demo (docs/DEMO.md).
