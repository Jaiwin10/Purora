// PURORA WhatsApp relay — runs beside WAHA. No dependencies (Node 22 fetch). Outbound HTTPS only.
// - Heartbeat: reports the WAHA session state (and the linked number, masked) to PURORA and receives work:
//   a pairing-code request (an admin entered the secondary number in the PURORA app) or an unlink command.
// - Pairing: asks WAHA for a "link with phone number" code and sends it back to PURORA, where the admin sees it.
// - Jobs: pulls queued Status jobs, posts them through WAHA's Status endpoint and reports WAHA's actual response.
//   A job is only "published" when WAHA returns success.
// - Self-healing: restarts a FAILED/STOPPED session; polls fast while pairing, slowly when idle.
const cfg = {
  api: (process.env.PURORA_API_URL ?? "").replace(/\/$/, ""),
  secret: process.env.WHATSAPP_RELAY_SECRET ?? "",
  waha: (process.env.WAHA_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  wahaKey: process.env.WAHA_API_KEY ?? "",
  session: process.env.WAHA_SESSION ?? "default",
  id: process.env.RELAY_ID ?? "purora-relay",
  every: Math.max(5, Number(process.env.POLL_SECONDS ?? 60)),
  once: process.argv.includes("--once"),
};
if (!cfg.api || !cfg.secret || !cfg.wahaKey) {
  console.error("[relay] PURORA_API_URL, WHATSAPP_RELAY_SECRET and WAHA_API_KEY are required.");
  process.exit(1);
}
const log = (...a) => console.log(new Date().toISOString(), "[relay]", ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let lastRestart = 0;
let version = null;

async function purora(path, body) {
  const res = await fetch(`${cfg.api}${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${cfg.secret}`, "x-relay-id": cfg.id, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`PURORA ${path} → ${res.status} ${json?.error?.message ?? ""}`);
  return json.data;
}

async function waha(path, body) {
  const res = await fetch(`${cfg.waha}${path}`, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": cfg.wahaKey, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(90_000),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = { raw: text.slice(0, 500) }; }
  return { ok: res.ok, status: res.status, json };
}

async function sessionState() {
  const s = await waha(`/api/sessions/${cfg.session}`);
  if (s.status === 404) {
    // First run: create and start the session; it waits in SCAN_QR_CODE until a number is linked.
    await waha(`/api/sessions`, { name: cfg.session, start: true });
    return { status: "STARTING", me: null };
  }
  return { status: s.json?.status ?? `HTTP_${s.status}`, me: s.json?.me ?? null, engine: s.json?.engine?.engine };
}

async function heartbeat(st) {
  try {
    if (!version) version = (await waha("/api/version")).json;
    return await purora("/api/v1/relay/whatsapp/heartbeat", {
      session: cfg.session, sessionStatus: st.status, me: st.me ? { id: st.me.id, pushName: st.me.pushName } : null,
      wahaVersion: version?.version, engine: st.engine ?? version?.engine,
    });
  } catch (e) {
    log("heartbeat failed:", e.message);
    return null;
  }
}

async function pair({ requestId, phoneNumber }) {
  try {
    let st = await sessionState();
    if (st.status === "WORKING") throw new Error("A number is already linked. Unlink it first.");
    if (st.status !== "SCAN_QR_CODE") {
      if (["STOPPED", "FAILED"].includes(st.status)) await waha(`/api/sessions/${cfg.session}/restart`, {});
      for (let i = 0; i < 30 && st.status !== "SCAN_QR_CODE"; i++) { await sleep(2000); st = await sessionState(); }
    }
    if (st.status !== "SCAN_QR_CODE") throw new Error(`WhatsApp session is ${st.status}. Try again in a minute.`);
    const r = await waha(`/api/${cfg.session}/auth/request-code`, { phoneNumber });
    if (!r.ok || !r.json?.code) throw new Error(r.json?.message ?? r.json?.error ?? `WAHA HTTP ${r.status}`);
    await purora("/api/v1/relay/whatsapp/pairing", { requestId, code: String(r.json.code) });
    log("pairing code issued");
  } catch (e) {
    log("pairing failed:", e.message);
    await purora("/api/v1/relay/whatsapp/pairing", { requestId, error: String(e.message).slice(0, 400) }).catch((x) => log(x.message));
  }
}

async function processJobs() {
  const seen = new Set();
  for (let i = 0; i < 5; i++) {
    let job;
    try { job = await purora("/api/v1/relay/whatsapp/next"); } catch (e) { return log("poll failed:", e.message); }
    if (!job || seen.has(job.jobId)) return; // one attempt per job per cycle
    seen.add(job.jobId);
    log(`job ${job.jobId} (attempt ${job.attempt})`);
    try {
      // Send the image bytes (not a URL) so WAHA never needs to reach PURORA's host itself.
      const img = await fetch(job.imageUrl, { signal: AbortSignal.timeout(30_000) });
      if (!img.ok) throw new Error(`creative download failed: HTTP ${img.status}`);
      const mimetype = (img.headers.get("content-type") ?? "image/jpeg").split(";")[0];
      const data = Buffer.from(await img.arrayBuffer()).toString("base64");
      const r = await waha(`/api/${cfg.session}/status/image`, { file: { mimetype, filename: `purora-status.${mimetype.endsWith("png") ? "png" : "jpg"}`, data }, caption: job.caption });
      const ok = r.ok && !r.json?.error;
      await purora("/api/v1/relay/whatsapp/result", { jobId: job.jobId, ok, wahaStatus: r.status, response: ok ? { id: r.json?.id?._serialized ?? r.json?.id ?? null, timestamp: r.json?.timestamp ?? null } : r.json, error: ok ? undefined : (r.json?.error ?? r.json?.message ?? `WAHA HTTP ${r.status}`) });
      log(ok ? `published ${job.jobId}` : `WAHA rejected ${job.jobId}: HTTP ${r.status}`);
    } catch (e) {
      await purora("/api/v1/relay/whatsapp/result", { jobId: job.jobId, ok: false, error: e.message }).catch(() => undefined);
      log("job failed:", e.message);
    }
  }
}

async function tick() {
  let st;
  try { st = await sessionState(); } catch (e) { log("WAHA unreachable:", e.message); st = { status: "UNREACHABLE", me: null }; }
  if (["FAILED", "STOPPED"].includes(st.status) && Date.now() - lastRestart > 5 * 60_000) {
    lastRestart = Date.now();
    log(`session is ${st.status} — restarting`);
    await waha(`/api/sessions/${cfg.session}/restart`, {}).catch((e) => log(e.message));
  }
  const d = await heartbeat(st);
  if (d?.command === "logout") {
    log("unlinking the number (logout)");
    await waha(`/api/sessions/${cfg.session}/logout`, {}).catch((e) => log(e.message));
  }
  if (d?.pairing) await pair(d.pairing);
  // Jobs are only claimed while the number is linked; otherwise they wait (and expire after 36 h).
  if (st.status === "WORKING") await processJobs();
  return d?.pollSeconds;
}

async function loop() {
  let next;
  try { next = await tick(); } catch (e) { log("tick failed:", e.message); }
  if (cfg.once) return;
  setTimeout(loop, Math.min(300, Math.max(5, next ?? cfg.every)) * 1000);
}
log(`relay ${cfg.id} → ${cfg.api}`);
await loop();
