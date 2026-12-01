"use client";
import { useMemo, useState } from "react";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Camera as Instagram, MessageCircle, RotateCcw, Smartphone } from "lucide-react";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { Badge, Button, Card, Empty, ErrorNote, Field, PageHeader, Spinner, cx, inputCls, useToast } from "@/components/ui";

const tone = (s: string) => (s === "PUBLISHED" || s === "SHARED" ? "good" : s === "FAILED" ? "bad" : s === "NOT_CONFIGURED" ? "neutral" : "warn") as "good" | "bad" | "neutral" | "warn";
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

export default function Publishing() {
  const toast = useToast();
  const [platform, setPlatform] = useState<Platform>("instagram");
  const posts = useLive<any>(useMemo(() => query(collection(db, "socialPosts"), where("businessId", "==", BUSINESS_ID), where("platform", "==", platform), orderBy("createdAt", "desc"), limit(60)), [platform]), [platform]);
  const [busy, setBusy] = useState<string | null>(null);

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
        <Card className="reveal mb-6 flex flex-wrap items-start gap-4 border-good/20 p-6">
          <Smartphone className="mt-0.5 size-5 shrink-0 text-good" />
          <div className="min-w-0 flex-1 text-sm text-mist">
            <p className="font-semibold text-porcelain">Posted from the PURORA Android app — one tap, no server</p>
            <p className="mt-1">WhatsApp has no official API for Status. Each day PURORA prepares the 9:16 Status image and caption and sends the admin a push notification. In the app, <b>Studio → WhatsApp Status</b> opens WhatsApp on “My status” with the image and caption ready; tap Send, then confirm in PURORA. A Status is shown as <b>shared</b> only after an admin confirms it. Status has no engagement metrics, so none are shown.</p>
          </div>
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
                  {p.method === "android-share" && <p className="mt-1 text-xs text-mist">Shared from the Android app · confirmed by an admin</p>}
                </div>
                <Badge tone={tone(p.status)}>{p.status.replaceAll("_", " ").toLowerCase()}</Badge>
                {platform !== "whatsapp_status" && !["PUBLISHED", "SHARED"].includes(p.status) && (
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
