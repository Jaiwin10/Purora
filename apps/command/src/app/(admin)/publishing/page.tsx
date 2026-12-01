"use client";
import { useEffect, useMemo, useState } from "react";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Camera as Instagram, MessageCircle, RotateCcw, Smartphone } from "lucide-react";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { Badge, Button, Card, Empty, ErrorNote, PageHeader, Spinner, cx, useToast } from "@/components/ui";

const tone = (s: string) => (s === "PUBLISHED" ? "good" : s === "FAILED" ? "bad" : s === "NOT_CONFIGURED" ? "neutral" : "warn") as "good" | "bad" | "neutral" | "warn";

export default function Publishing() {
  const toast = useToast();
  const [platform, setPlatform] = useState<"instagram" | "whatsapp_status">("instagram");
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
          <button onClick={() => setPlatform("whatsapp_status")} className={cx("flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold", platform === "whatsapp_status" ? "bg-good text-ink" : "text-mist")}><MessageCircle className="size-3.5" /> WhatsApp Status</button>
        </div>
      </PageHeader>

      {platform === "whatsapp_status" && (
        <Card className="reveal mb-6 grid gap-6 border-good/20 p-6 md:grid-cols-4">
          <div><p className="text-xs uppercase tracking-[.18em] text-dim">Relay</p><div className="mt-2"><Badge tone={relayOnline ? "good" : "bad"}>{relayOnline ? "Online" : heartbeatAge == null ? "Never connected" : `Last seen ${Math.round(heartbeatAge)} min ago`}</Badge></div></div>
          <div><p className="text-xs uppercase tracking-[.18em] text-dim">WAHA session</p><div className="mt-2"><Badge tone={w?.sessionStatus === "WORKING" ? "good" : "warn"}>{w?.sessionStatus ?? "Unknown"}</Badge></div><p className="mt-1 text-xs text-mist">{w?.session ?? "—"}{w?.engine ? ` · ${w.engine}` : ""}</p></div>
          <div><p className="text-xs uppercase tracking-[.18em] text-dim">Linked number</p><p className="mt-2 flex items-center gap-2 font-semibold"><Smartphone className="size-4 text-good" />{w?.connectedNumberMasked ?? "Not linked"}</p><p className="text-xs text-mist">{w?.pushName ?? "Secondary number only"}</p></div>
          <div className="text-xs text-mist"><p className="uppercase tracking-[.18em] text-dim">How it works</p><p className="mt-2">WAHA runs in Docker on an always-on machine with the relay beside it (infra/waha). The relay pulls queued Statuses from PURORA and posts through WAHA's Status endpoint. A post is marked published only when WAHA confirms. Engagement metrics aren't available for Status, so none are shown.</p></div>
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
                {(p.status === "FAILED" || (platform === "instagram" && p.status !== "PUBLISHED" && p.status !== "NOT_CONFIGURED")) && (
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
