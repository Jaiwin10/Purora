# WhatsApp Status automation (WAHA)

PURORA posts the daily product creative to the **Status of a dedicated secondary WhatsApp number** using [WAHA](https://waha.devlike.pro) (WhatsApp HTTP API) in Docker.

## What was verified

Checked against the real `devlikeapro/waha` image, version **2026.10.1, Core (free) tier, WEBJS engine**:

- `POST /api/{session}/status/image` exists. Its body is `{ file: { mimetype, url } | { mimetype, data(base64), filename }, caption }`.
- In the Core tier the WEBJS engine **implements** image Status (the base class gates it behind Plus, but the WEBJS Core engine overrides it). No paid plan is needed for image Status on WEBJS.
- WAHA rejects Status calls unless the session is `WORKING` (linked). The PURORA relay was run against WAHA in the `SCAN_QR_CODE` state: it reported the real error, retried, then marked the job **FAILED** after 3 attempts. It never claimed success.

Not verified yet: an actual Status appearing on a phone. That needs your secondary number to be linked (step 4 below).

## How it fits together

```
Vercel Cron (daily) ──► PURORA API: build creative, queue "whatsapp_status" job in Firestore
                                         ▲                    │
                         heartbeat/result│                    │ GET next job (Bearer secret)
                                         │                    ▼
                    ┌──────────── your always-on machine ─────────────┐
                    │  relay (node) ──► WAHA (Docker, localhost only) ──► WhatsApp (secondary number)
                    └─────────────────────────────────────────────────┘
```

- WAHA is **never exposed to the internet**. Its port is bound to `127.0.0.1`. The relay talks to it over the private Docker network and talks to PURORA over HTTPS with a shared secret.
- The relay downloads the creative and sends the image bytes to WAHA, so WAHA doesn't need to reach PURORA's host.
- A job is marked **PUBLISHED** only when WAHA returns success. The WAHA HTTP status and response are stored on the post.
- Command → Publishing → WhatsApp shows relay online/offline, session state, the linked number (last 4 digits only), history, failures and a Retry button.
- WhatsApp does not expose Status view counts to linked devices in a supported way, so PURORA shows **no engagement metrics** for Status (Instagram metrics are separate).

## Setup

1. **Secondary number:** use a separate phone (or a second SIM in WhatsApp Business) with a number used only for PURORA. **Never link your personal number.**
2. On the machine that will stay on (see below), install Docker Desktop (macOS/Windows) or Docker Engine (Linux), then:

   ```bash
   cd infra/waha
   ```

   ```bash
   cp .env.example .env
   ```

   Fill in `.env`: `WAHA_API_KEY` and `WAHA_DASHBOARD_PASSWORD` (random values, e.g. `openssl rand -hex 24`), `PURORA_API_URL` (your Vercel URL), `WHATSAPP_RELAY_SECRET` (the same value as in Vercel).
3. Start it:

   ```bash
   docker compose up -d
   ```

4. **Link the number:** open <http://localhost:3000/dashboard> on that machine and log in with the dashboard username and password. The relay creates the `default` session. Open it, show the QR code, and on the **secondary phone** go to **WhatsApp → Settings → Linked devices → Link a device** and scan it. The status should change to `WORKING`.
5. Check Command → Publishing → WhatsApp Status: **Relay: Online**, **Session: WORKING**, linked number `••••1234`.
6. Growth Studio → **Run today's automation** (or wait for the daily cron). Within a minute the relay posts the Status and the job turns **published**.

## Where to run it

| Option | Works when your laptop is off? | Notes |
|---|---|---|
| MacBook (Docker Desktop) | **No** | Good for testing and the demo recording. Posts are missed while it's asleep or off; the job stays queued and is sent when the relay comes back. |
| Always-on home machine (mini PC, old laptop, Raspberry Pi 4/5 with 4 GB+) | Yes | Cheapest reliable option. |
| VPS (2 vCPU / 2–4 GB RAM, e.g. any ₹400–800/month provider) | Yes | Most reliable. Keep port 3000 closed to the internet; use an SSH tunnel to reach the dashboard. |

WAHA with the WEBJS engine runs a headless Chromium, so allow about 1 GB of RAM.

## Risks to know about

- WAHA automates **WhatsApp Web**. It isn't an official WhatsApp Business API, and WhatsApp may restrict or ban numbers that behave like automation. That's why only the secondary number is used, at one Status per day. There is no guarantee against restrictions.
- If the phone is offline for a long time or WhatsApp logs out linked devices, the session drops to `SCAN_QR_CODE`. The dashboard shows this and jobs fail honestly until you re-scan.
- WhatsApp Status reaches only contacts who have the secondary number saved.

## Troubleshooting

- `docker compose logs -f relay` shows each heartbeat and job.
- **Relay offline in Command:** the machine is off, `PURORA_API_URL` is wrong, or the secrets don't match (`401`).
- **Session `SCAN_QR_CODE` / `FAILED`:** re-link from the dashboard.
- **Failed jobs:** Command → Publishing → WhatsApp → **Retry**.
