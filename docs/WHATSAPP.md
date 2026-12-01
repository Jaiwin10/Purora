# WhatsApp Status automation (WAHA on Oracle Cloud)

PURORA posts the daily product creative to the **Status of a dedicated secondary WhatsApp number** using [WAHA](https://waha.devlike.pro) (WhatsApp HTTP API). WAHA and a small PURORA relay run in Docker on an **Oracle Cloud Always Free VM**, so posting works while your laptop is off. Everything is controlled from the PURORA Android app (**Studio** tab, admin account) or the website (**Publishing → WhatsApp Status**).

## What was verified

Checked against the real `devlikeapro/waha` image, version **2026.10.1, Core (free) tier**:

- `POST /api/{session}/status/image` takes `{ file: { mimetype, url } | { mimetype, data(base64), filename }, caption }`. Image Status is implemented in Core for the **GOWS** engine (`sendImageStatus` → `sendMedia`) and for WEBJS. No paid plan is needed.
- Pairing codes: `POST /api/{session}/auth/request-code { phoneNumber }` returns `{ code }`. GOWS issues it while the session is in `SCAN_QR_CODE`.
- `devlikeapro/waha:gows` (x86_64) and `:gows-arm` (ARM64) are published. GOWS needs no browser, so it fits the 1 GB `VM.Standard.E2.1.Micro` shape (setup adds 2 GB swap).
- The relay ↔ PURORA protocol (heartbeat, pairing hand-off once, code delivery, linked state, masking, permissions) is covered by the API end-to-end tests. An earlier run against real WAHA in `SCAN_QR_CODE` showed the relay reporting the true state and never claiming a post.

Not verified yet: a Status appearing on a phone. That needs your secondary number to be linked (step 3).

## How it fits together

```
Vercel Cron (10:00 IST) ─► PURORA API: build creative, queue "whatsapp_status" job ◄── Studio: "WhatsApp Status"
                                    ▲                │
             heartbeat (+ pairing   │                │ next job (Bearer secret)
             requests, unlink)      │                ▼
               ┌──────── Oracle Cloud Always Free VM (outbound HTTPS only) ────────┐
               │  relay (node) ──► WAHA, GOWS engine (localhost only) ──► WhatsApp  │
               └────────────────────────────────────────────────────────────────────┘
```

- **No inbound ports.** WAHA listens on `127.0.0.1` only; the relay calls PURORA over HTTPS with a shared secret. WAHA's API key and dashboard password are generated on the VM and never leave it.
- **Linking without a QR:** the admin enters the secondary number in PURORA → the relay asks WAHA for a pairing code → the code appears in the app → type it in WhatsApp on the secondary phone.
- **Truthful status:** a job is **PUBLISHED** only when WAHA returns success (HTTP status and response are stored). Jobs wait while no number is linked and expire after 36 hours, so a late link never floods Status with old posts.
- **Self-healing:** the relay restarts a `FAILED`/`STOPPED` session, polls every 5 s while pairing, 20 s while unlinked and 60 s when linked. PURORA tells it the interval, and idle heartbeats are throttled to stay inside Firestore's free quota.
- WhatsApp does not expose Status view counts to linked devices in a supported way, so PURORA shows **no engagement metrics** for Status.

## Setup (about 15 minutes, once)

1. **Oracle Cloud account:** sign up at <https://signup.cloud.oracle.com> (Free Tier). Pick **India South (Hyderabad)** or **India West (Mumbai)** as the home region. A card is needed for identity checks; Always Free resources are not charged.
2. **Create the VM:** **☰ → Compute → Instances → Create instance**.
   - Keep the default image (Oracle Linux) or pick Ubuntu — the script handles both. Shape: any **Always Free-eligible** one (`VM.Standard.E2.1.Micro`, or `VM.Standard.A1.Flex` if available).
   - Networking: keep the defaults (new VCN with a public IP, for outbound access).
   - SSH keys: **No SSH keys** is fine (nothing needs to log in).
   - **Show advanced options → Management → Cloud-init script → Choose cloud-init script file** → select `purora-oracle-setup.sh` (generated below) → **Create**.

   Generate the file (it contains the relay secret — never commit it):

   ```bash
   PURORA_API_URL=https://your-app.vercel.app WHATSAPP_RELAY_SECRET=same-as-vercel node infra/waha/oracle/build-setup.mjs > purora-oracle-setup.sh
   ```

   After 5–10 minutes the Studio card changes from "Server not set up" to "No number linked".
3. **Link the secondary number:** Studio → WhatsApp Status → enter the number (with country code) → **Get pairing code**. On the **secondary phone**: WhatsApp → Settings → **Linked devices → Link a device → Link with phone number instead** → type the code. The card turns **Linked ••••1234**. **Never link your personal number.**
4. Studio → **WhatsApp Status** (or wait for the daily run). Within a minute the relay posts it and the job turns **published**.

Other hosts work too: run `docker compose up -d` in `infra/waha` on any always-on Linux machine (copy `.env.example` to `.env` first). A laptop works for testing, but posts wait while it sleeps.

## Risks to know about

- WAHA automates **WhatsApp Web**. It isn't the official WhatsApp Business API, and WhatsApp may restrict numbers that behave like automation. That's why only a secondary number is used, at one Status per day. There is no guarantee against restrictions.
- If the phone stays offline for about 14 days, or WhatsApp logs out linked devices, the session returns to `SCAN_QR_CODE`. Studio shows this; request a new code.
- Oracle can reclaim Always Free VMs it considers idle over 7 days (95th-percentile CPU and network under 20%, plus memory on Ampere A1). This relay is light, so it may count as idle. Upgrading the account to **Pay As You Go** (still free within Always Free limits) avoids reclamation; otherwise create a new VM with the same file and re-link.
- WhatsApp Status reaches only contacts who have the secondary number saved.

## Troubleshooting

- **"Server not set up" after 15 minutes:** in the Oracle console open the instance → **Console connection** or check that it has a public IP (outbound internet). Setup logs are in `/var/log/purora-waha-setup.log`; relay logs: `cd /opt/purora-waha && docker compose logs -f relay`.
- **"Server offline":** the VM is stopped, or the relay secret doesn't match Vercel (`401` in the relay log).
- **Pairing code error:** request a new code; codes expire after about 2 minutes. If the number is already linked, unlink it first.
- **Failed or expired jobs:** Studio → Recent publishing → **Retry** (or Publishing → WhatsApp → Retry on the website).
