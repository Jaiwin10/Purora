"use client";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Camera as Instagram, CircleDashed, Copy, MessageCircle, RotateCcw, Smartphone } from "lucide-react";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { Badge, Button, Card, Empty, ErrorNote, Field, PageHeader, Spinner, cx, inputCls, useToast } from "@/components/ui";

const tone = (s: string) => (s === "PUBLISHED" ? "good" : s === "FAILED" || s === "EXPIRED" ? "bad" : s === "NOT_CONFIGURED" ? "neutral" : "warn") as "good" | "bad" | "neutral" | "warn";
type Platform = "instagram" | "instagram_story" | "whatsapp_status";

/** Connect Instagram by pasting an access token; PURORA verifies it with Instagram and stores it server-side. */
function InstagramConnect() {
  const toast = useToast();
  const st = useLiveDoc<any>(doc(db, "integrationStatus", "instagram"), []);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const account = st.data?.account as string | undefined;
  const call = async (fn: () => Promise<any>, msg: (r: any) => string) => { setBusy(true); try { toast("good", msg(await fn())); setToken(""); } catch (e: any) { toast("bad", e.message); } finally { setBusy(false); } };
  return (
    <Card className="reveal mb-6 grid gap-6 border-lavender/20 p-6 md:grid-cols-3">
      <div><p className="text-xs uppercase tracking-[.18em] text-dim">Instagram account</p><div className="mt-2"><Badge tone={account ? "good" : "warn"}>{account ? `@${account}` : "Not connected"}</Badge></div>{st.data?.lastResult === "ERROR" && <p className="mt-2 text-xs text-bad">{st.data.lastDetail}</p>}</div>
      {account ? (
        <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 text-xs text-mist"><p>The daily post and Story publish automatically at 10:00 IST. The token refreshes itself every 20 days.</p><Button size="sm" variant="ghost" loading={busy} onClick={() => call(() => api("/api/v1/admin/instagram", { method: "DELETE" }), () => "Instagram disconnected.")}>Disconnect</Button></div>
      ) : (
        <div className="md:col-span-2 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Access token" hint="Meta for Developers → your app → Instagram → API setup → Generate token. Stored on the server only."><input className={inputCls} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="IGAA…" /></Field>
          <Button disabled={token.trim().length < 40} loading={busy} onClick={() => call(() => api("/api/v1/admin/instagram", { body: { accessToken: token.trim() } }), (r) => `Connected as @${r.username}.`)}>Connect</Button>
        </div>
      )}
    </Card>
  );
}

/** Link the secondary WhatsApp number with a pairing code issued through the relay. */
function WhatsAppPairing({ w, online, now }: { w: any; online: boolean; now: number }) {
  const toast = useToast();
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const p = w?.pairing;
  const fresh = !!p && (!p.requestedAt || now - p.requestedAt.toDate().getTime() < 10 * 60_000);
  const working = w?.sessionStatus === "WORKING";
  const waiting = fresh && ["REQUESTED", "WAITING_FOR_CODE"].includes(p.state);
  const code = fresh && p.state === "CODE_READY" && !working ? (p.code as string) : null;
  const send = async (body: object, msg: string) => { setBusy(true); try { await api("/api/v1/admin/whatsapp", { body }); toast("good", msg); } catch (e: any) { toast("bad", e.message); } finally { setBusy(false); } };
  if (!online) return <p className="text-xs text-mist md:col-span-4">The relay is offline, so a number can't be linked yet. Start the WhatsApp server (docs/WHATSAPP.md); it checks in on its own.</p>;
  if (working) return <div className="md:col-span-4 flex items-center justify-end"><Button size="sm" variant="ghost" loading={busy} onClick={() => send({ action: "unlink" }, "Unlinking — the relay logs the number out within a minute.")}>Unlink number</Button></div>;
  return (
    <div className="md:col-span-4 grid gap-4 border-t border-line/40 pt-5 md:grid-cols-2">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <Field label="Secondary WhatsApp number" hint="With country code; 10 digits are treated as +91."><input className={inputCls} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="91 98765 43210" /></Field>
        <Button disabled={phone.replace(/\D/g, "").length < 10 || waiting} loading={busy || waiting} onClick={() => send({ action: "pair", phoneNumber: phone }, "Requested — the code appears here in a few seconds.")}>{code ? "New code" : "Get pairing code"}</Button>
      </div>
      <div className="text-xs text-mist">
        {code ? (
          <>
            <p className="uppercase tracking-[.18em] text-dim">Pairing code for {p.phoneMasked}</p>
            <p className="mt-1 flex items-center gap-3 font-display text-3xl tracking-[.2em] text-porcelain">{code}<button aria-label="Copy code" onClick={() => navigator.clipboard?.writeText(code.replace(/-/g, ""))}><Copy className="size-4 text-mist hover:text-porcelain" /></button></p>
            <p className="mt-2">On the secondary phone: WhatsApp → Settings → Linked devices → Link a device → “Link with phone number instead” → type the code. It expires in about 2 minutes.</p>
          </>
        ) : waiting ? <p className="flex items-center gap-2"><CircleDashed className="size-4 animate-spin" /> Asking WhatsApp for a code…</p> : fresh && p.state === "FAILED" ? <p className="text-bad">{p.error}</p> : <p>Enter the spare number that posts the daily Status. You'll get an 8-character code to type into WhatsApp on that phone — no QR scanning needed.</p>}
      </div>
    </div>
  );
}

export default function Publishing() {
  const toast = useToast();
  const [platform, setPlatform] = useState<Platform>("instagram");
  const posts = useLive<any>(useMemo(() => query(collection(db, "socialPosts"), where("businessId", "==", BUSINESS_ID), where("platform", "==", platform), orderBy("createdAt", "desc"), limit(60)), [platform]), [platform]);
  const wa = useLiveDoc<any>(doc(db, "integrationStatus", "whatsapp"), []);
  const [busy, setBusy] = useState<string | null>(null);
  const w = wa.data;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const heartbeatAge = w?.lastHeartbeatAt ? (now - w.lastHeartbeatAt.toDate().getTime()) / 60000 : null;
  const relayOnline = heartbeatAge != null && heartbeatAge < 10;

  return (
    <>
      <PageHeader eyebrow="Growth" title="Publishing history">
        <div className="flex rounded-full border border-line p-1">
          <button onClick={() => setPlatform("instagram")} className={cx("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold", platform === "instagram" ? "bg-lavender text-ink" : "text-mist")}><Instagram className="size-3.5" /> Instagram</button>
          <button onClick={() => setPlatform("instagram_story")} className={cx("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold", platform === "instagram_story" ? "bg-apricot text-ink" : "text-mist")}><Instagram className="size-3.5" /> Stories</button>
          <button onClick={() => setPlatform("whatsapp_status")} className={cx("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold", platform === "whatsapp_status" ? "bg-good text-ink" : "text-mist")}><MessageCircle className="size-3.5" /> WhatsApp Status</button>
        </div>
      </PageHeader>

      {platform !== "whatsapp_status" && <InstagramConnect />}
      {platform === "whatsapp_status" && (
        <Card className="reveal mb-6 grid gap-6 border-good/20 p-6 md:grid-cols-4">
          <div><p className="text-xs uppercase tracking-[.18em] text-dim">Relay</p><div className="mt-2"><Badge tone={relayOnline ? "good" : "bad"}>{relayOnline ? "Online" : heartbeatAge == null ? "Never connected" : `Last seen ${Math.round(heartbeatAge)} min ago`}</Badge></div></div>
          <div><p className="text-xs uppercase tracking-[.18em] text-dim">WAHA session</p><div className="mt-2"><Badge tone={w?.sessionStatus === "WORKING" ? "good" : "warn"}>{w?.sessionStatus ?? "Unknown"}</Badge></div><p className="mt-1 text-xs text-mist">{w?.session ?? "—"}{w?.engine ? ` · ${w.engine}` : ""}</p></div>
          <div><p className="text-xs uppercase tracking-[.18em] text-dim">Linked number</p><p className="mt-2 flex items-center gap-2 font-semibold"><Smartphone className="size-4 text-good" />{w?.connectedNumberMasked ?? "Not linked"}</p><p className="text-xs text-mist">{w?.pushName ?? "Secondary number only"}</p></div>
          <div className="text-xs text-mist"><p className="uppercase tracking-[.18em] text-dim">How it works</p><p className="mt-2">WAHA (GOWS engine) runs with the relay on an always-on server — an Oracle Cloud free VM (infra/waha/oracle). The relay pulls queued Statuses from PURORA and posts through WAHA's Status endpoint; a post is marked published only when WAHA confirms. Status has no engagement metrics, so none are shown.</p></div>
          <WhatsAppPairing w={w} online={relayOnline} now={now} />
        </Card>
      )}

      <Card className="reveal overflow-hidden">
        {posts.loading ? <Spinner /> : posts.error ? <div className="p-6"><ErrorNote error={posts.error} /></div> : posts.data.length === 0 ? <Empty title="Nothing published yet" body="The daily automation and Growth Studio publish here." /> : (
          <ul className="divide-y divide-line/40">
            {posts.data.map((p) => (
              <li key={p.id} className={cx("flex flex-wrap items-center gap-4 p-4", posts.fresh.has(p.id) && "row-new")}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.assetUrl} alt="" className={cx("rounded-lg bg-panel object-cover", platform === "instagram" ? "h-20 w-16" : "h-24 w-[54px]")} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{p.productName}</p>
                  <p className="line-clamp-2 max-w-2xl text-xs text-mist">{p.caption}</p>
                  <p className="mt-1 text-xs text-dim">Created {ago(p.createdAt)}{p.publishedAt ? ` · published ${dateTime(p.publishedAt)}` : ""} · attempts {p.attempts ?? 0}</p>
                  {p.error && <p className="mt-1 text-xs text-bad">{p.error}</p>}
                  {p.mediaId && <p className="mt-1 text-xs text-mist">Media ID {p.mediaId}{p.permalink ? <> · <a href={p.permalink} target="_blank" rel="noreferrer" className="text-aqua hover:underline">open</a></> : null}</p>}
                  {p.wahaHttpStatus && <p className="mt-1 text-xs text-mist">WAHA responded HTTP {p.wahaHttpStatus}</p>}
                </div>
                <Badge tone={tone(p.status)}>{p.status.replaceAll("_", " ").toLowerCase()}</Badge>
                {(p.status === "FAILED" || p.status === "EXPIRED" || (platform !== "whatsapp_status" && p.status !== "PUBLISHED")) && (
                  <Button size="sm" variant="ghost" loading={busy === p.id} onClick={async () => {
                    setBusy(p.id);
                    try { await api(`/api/v1/growth/posts/${p.id}/retry`, { body: {} }); toast("good", "Retry started."); } catch (e: any) { toast("bad", e.message); } finally { setBusy(null); }
                  }}><RotateCcw className="size-3.5" /> Retry</Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
