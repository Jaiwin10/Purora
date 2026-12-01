# PURORA setup guide

Everything that needs **your** accounts, in the order that unblocks the most. Each step ends with the exact values to paste and where. Nothing here asks you to edit code.

Values marked **SECRET** go only into Vercel / EAS / the WAHA `.env` — never into chat, Git or screenshots.

| # | Service | Time | Unlocks |
|---|---|---|---|
| 1 | [Firebase](#firebase) | 10 min | Everything (auth, database, push) |
| 2 | [Gemini](#gemini) + [Cloudflare](#cloudflare-workers-ai-free-images) | 8 min | AI captions (Gemini); product photos and creative backgrounds (Cloudflare, free) |
| 3 | [Vercel](#vercel) | 5 min | Live PURORA Command + API |
| 4 | [Expo / EAS](#expo--eas-android-build) | 10 min | Installable Android APK |
| 5 | [Razorpay](#razorpay) | 5 min | Online payments (test mode) |
| 6 | [Cloudinary](#cloudinary) | 3 min | Public image hosting for Instagram, service photos |
| 7 | [Instagram](#instagram) | 15 min | Daily automated post |
| 8 | [Brevo](#email-brevo) | 5 min | Transactional email |
| 9 | [TextBee](#sms-textbee) | 10 min | SMS via a spare Android phone |
| 10 | [WhatsApp (WAHA)](#whatsapp-waha) | 15 min | Daily WhatsApp Status from the secondary number |

---

## Firebase

1. Go to <https://console.firebase.google.com> → **Add project** → name it `purora` (Google Analytics: off is fine). Stay on the free **Spark** plan.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database → Production mode → Location `asia-south1 (Mumbai)` → Create.** (Location can't be changed later.)
4. **Project settings (gear) → General → Your apps → Web (`</>`)** → nickname `purora-command` → Register. Copy the `firebaseConfig` values; they are public identifiers:
   - `apiKey` → `NEXT_PUBLIC_FIREBASE_API_KEY` (Vercel) and `EXPO_PUBLIC_FIREBASE_API_KEY` (EAS)
   - `authDomain`, `projectId`, `appId`, `messagingSenderId` → the matching `NEXT_PUBLIC_…` and `EXPO_PUBLIC_…` names
5. Same screen → **Add app → Android** → package name **`com.purora.app`** → Register → **Download `google-services.json`**. Keep the file; it goes to EAS (step 4 of the Expo section).
6. **Project settings → Service accounts → Generate new private key.** This JSON is a full admin credential (**SECRET**).
   - For Vercel: `base64 -w0 purora-xxxx.json` (macOS: `base64 -i purora-xxxx.json`) → paste the output as `FIREBASE_SERVICE_ACCOUNT_BASE64`.
7. Deploy the security rules and indexes, then seed the catalogue and demo accounts (from the repo root, with the JSON path):

   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=./purora-xxxx.json npx firebase deploy --only firestore --project <projectId>
   ```

   ```bash
   GOOGLE_APPLICATION_CREDENTIALS=./purora-xxxx.json SEED_DEMO_PASSWORD='choose-a-demo-password' pnpm seed
   ```

   The seed is idempotent (safe to re-run) and never overwrites live stock or price edits. It creates `admin@purora.demo`, `customer@purora.demo`, `dealer@purora.demo`, `newdealer@purora.demo` (pending) and `tech@purora.demo`, all with the password you chose.
8. Delete the service-account JSON from your laptop when you're done (you can generate a new one any time).

## Gemini

1. <https://aistudio.google.com/apikey> → **Create API key** (pick or create a Google Cloud project).
2. `GEMINI_API_KEY` (**SECRET**) → Vercel.
3. Default text model: `gemini-3.6-flash` (older `gemini-2.5-flash` is closed to new keys). PURORA falls back automatically to `gemini-flash-latest` when a model is busy or retired.
4. Note: free Gemini keys currently have **no image quota**, so images use Cloudflare (below). With billing enabled you can switch back with `IMAGE_PROVIDER=gemini`.

## Cloudflare Workers AI (free images)

1. Sign up at <https://dash.cloudflare.com/sign-up>.
2. **AI → Workers AI → Use REST API → Create a Workers AI API Token.** Copy the token (**SECRET**) and the **Account ID** shown on the same page.
3. Vercel: `IMAGE_PROVIDER=cloudflare`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_TOKEN`.
4. The 58 catalogue photos are already generated and committed (FLUX.1 schnell). To regenerate one: `CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_AI_TOKEN=... pnpm --filter @purora/scripts images -- --force pur-ro-aster`.

## Vercel

1. <https://vercel.com/new> → **Import** the GitHub repository.
2. **Root Directory: `apps/command`** (Framework preset Next.js; install/build commands come from `apps/command/vercel.json`).
3. **Environment Variables**: paste every variable from `apps/command/.env.example` that you have values for. Generate the two random secrets with `openssl rand -hex 24`:
   - `CRON_SECRET` — Vercel Cron sends it automatically to `/api/jobs/daily` (runs daily at 10:00 IST).
   - `WHATSAPP_RELAY_SECRET` — also goes into the WAHA `.env`.
4. **Deploy.** Then open `https://<your-app>.vercel.app/login` and sign in as `admin@purora.demo`.
5. Check **Command → Integrations** and press **Test connection** on each configured service.

## Expo / EAS (Android build)

1. Create an account at <https://expo.dev/signup>.
2. From `apps/mobile`:

   ```bash
   npx eas-cli@latest login
   ```

   ```bash
   npx eas-cli@latest init
   ```

3. Set the app's public config for builds (repeat for each variable in `apps/mobile/.env.example`, with your values):

   ```bash
   npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<your-app>.vercel.app --visibility plaintext
   ```

4. Upload `google-services.json` as a file variable (enables native FCM push):

   ```bash
   npx eas-cli@latest env:create --environment preview --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret
   ```

5. Build the APK (cloud build, ~15–30 min in the free queue):

   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```

6. **Install on your phone:** open the build link EAS prints (or scan its QR) on the phone → download the `.apk` → allow "Install unknown apps" for your browser when prompted → open PURORA.

## Razorpay

1. Sign up at <https://dashboard.razorpay.com/signup> → switch the toggle to **Test Mode** (no KYC needed).
2. **Account & Settings → API Keys → Generate Test Key** → `RAZORPAY_KEY_ID` (`rzp_test_…`) and `RAZORPAY_KEY_SECRET` (**SECRET**) → Vercel.
3. **Account & Settings → Webhooks → Add New Webhook**: URL `https://<your-app>.vercel.app/api/v1/payments/webhook`, a secret of your choice → `RAZORPAY_WEBHOOK_SECRET`, events `payment.captured` and `payment.failed`.
4. Test card: `4111 1111 1111 1111`, any future expiry, any CVV; for UPI use `success@razorpay`.

## Cloudinary

1. <https://cloudinary.com/users/register_free> → Dashboard → **API Keys**.
2. `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (**SECRET**) → Vercel.
3. Optional: mirror the product photos to Cloudinary's CDN with `pnpm --filter @purora/scripts upload-images`, then `USE_CLOUDINARY_IMAGES=1 pnpm seed -- --catalog-only`. Without Cloudinary, creatives and photos are served from PURORA itself, which Instagram can still fetch.

## Instagram

PURORA uses the **Instagram API with Instagram Login** (no Facebook Page required). Posts and Stories go to the PURORA Instagram account.

1. In the Instagram app: **Settings → Account type and tools → Switch to professional account → Business** (Stories through the API need a Business account).
2. <https://developers.facebook.com/apps> → **Create app** → use case **Manage messaging & content on Instagram** (or **Other → Business**, then add the **Instagram** product).
3. **App roles → Roles → Add people → Instagram Tester** → the PURORA Instagram username. In Instagram: **Settings → Apps and websites → Tester invites → Accept**.
4. **Instagram → API setup with Instagram login → Generate access tokens → Add account** → log in → copy the **access token**.
5. **Connect in PURORA** — Android app: **Studio → Instagram → paste the token → Connect Instagram** (or the website: **Publishing → Instagram**). PURORA verifies it with Instagram, shows `@username`, and stores it server-side only (Firestore `secrets/instagram`, unreadable by any client). It refreshes itself every 20 days.
   *Alternative:* Vercel env vars `INSTAGRAM_USER_ID` and `INSTAGRAM_ACCESS_TOKEN` (**SECRET**). A token connected in PURORA takes precedence.
6. Studio → **Post to Instagram** / **Post story**, or wait for the daily run (10:00 IST: post + Story + WhatsApp Status).

The app can stay in **Development** mode: development apps can publish to accounts that have a role on the app. Publishing limit: 50 posts per 24 hours.

## Email (Brevo)

1. <https://www.brevo.com> → sign up (free: 300 emails/day).
2. **Senders, domains & dedicated IPs → Senders → Add a sender** → use an email you own (e.g. a Gmail) → click the verification link Brevo emails you.
3. **SMTP & API → API keys → Generate a new API key** → `BREVO_API_KEY` (**SECRET**); `BREVO_SENDER_EMAIL` = the verified sender; `ADMIN_NOTIFY_EMAIL` = where admin alerts go.
4. Without your own domain, some inboxes may file mail from a free-mail sender under spam; add a domain later for better delivery.

## SMS (TextBee)

1. <https://textbee.dev> → sign up → **Dashboard → Register device**.
2. Install the TextBee app on the spare Android phone (with a SIM that can send SMS), open it, scan the dashboard QR, grant SMS permission. Keep the phone powered and online.
3. **Dashboard → API key → Generate** → `TEXTBEE_API_KEY` (**SECRET**); copy the device ID → `TEXTBEE_DEVICE_ID`.
4. Messages are sent from that phone's number and use its SMS plan. If SMS isn't configured, PURORA records the SMS channel as skipped and Integrations shows "Implemented but not configured".

## WhatsApp (WAHA)

See [WHATSAPP.md](WHATSAPP.md) — Oracle Cloud Always Free VM in one upload, linking with a pairing code from the app, risks and troubleshooting.

## Local development (no accounts needed)

```bash
pnpm bootstrap
```

This installs dependencies, runs the unit tests, starts the Firebase emulators, seeds demo data and starts Command on <http://localhost:3000> (admin `admin@purora.demo` / `PuroraDemo#2026`). For the app against the emulators: `cd apps/mobile && EXPO_PUBLIC_USE_EMULATORS=1 EXPO_PUBLIC_API_URL=http://10.0.2.2:3000 npx expo start` on an Android emulator, or a development build on a phone.
