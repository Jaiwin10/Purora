# WhatsApp Status (one tap from the Android app)

WhatsApp has no official API for posting Status. Unofficial gateways such as WAHA need an always-on server (and usually a paid or card-verified host), so PURORA uses the phone the admin already has: **the PURORA Android app hands today's Status image to WhatsApp, and the admin presses Send.**

## How it works

1. **Every day at 10:00 IST** the automation picks a product, writes the copy with Gemini (checked by the claim guardrail) and renders a 9:16 Status image from the real catalogue photo. It records a `whatsapp_status` post as **READY** and sends the admins a push notification: *"Today's WhatsApp Status is ready."*
2. In the app, an admin opens **Studio** and taps **WhatsApp Status**. PURORA downloads the image, then opens **WhatsApp** (or **WhatsApp Business**, chosen in Studio) addressed to **My status**, with the caption filled in and copied.
3. The admin presses **Send** in WhatsApp, returns to PURORA and taps **Yes, posted**. The post becomes **SHARED**, recorded as admin-confirmed with `method: "android-share"`.

## Honest status

- PURORA can't see what happens inside WhatsApp, so a Status is **never** shown as automatically published. It is **READY** until an admin confirms, then **SHARED**.
- Status has no engagement API, so PURORA shows no view counts.
- The app opens WhatsApp with the hint `jid = status@broadcast`, which goes straight to My status on current WhatsApp versions. If a version ignores the hint, WhatsApp shows its contact picker with **My status** at the top.
- Use the app that holds the number the Status should appear on. For a separate business number, pick **WhatsApp Business** in Studio.

## Instagram from the same screen

- **Connected** (token pasted in Studio, see [SETUP.md](SETUP.md#instagram)): **Post to Instagram** and **Post story** publish through the Instagram API, and the daily run posts both automatically.
- **Not connected yet:** the same buttons read **Share to Instagram** and **Share story**. They open Instagram with the image (choose Feed or Story) and copy the caption, and the admin confirms in the same way.

## Technical notes

- `apps/mobile/modules/purora-share` is a small local Expo module (Kotlin, about 40 lines) that sends an Android `ACTION_SEND` intent to a specific app. If neither app is installed, it falls back to the system share sheet.
- Images are shared through expo-file-system's `FileProvider` (`content://` URI with a temporary read grant). Nothing is uploaded anywhere new.
- Server: `POST /api/v1/growth/campaigns/{id}/publish {platform:"whatsapp_status"}` prepares the post. `POST /api/v1/growth/campaigns/{id}/shared {platform}` (admin only, audited) records the confirmation.
