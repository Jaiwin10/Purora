"use client";
import { useMemo, useState } from "react";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Camera as Instagram, MessageCircle, Play, RefreshCw, Sparkles, Wand2, Check, ShieldCheck, ZoomIn } from "lucide-react";
import { retailUnitPrice } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useApi, useLive, useLiveDoc } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago, dateTime, formatINR } from "@/lib/format";
import { Badge, Button, Card, Drawer, Empty, ErrorNote, Field, inputCls, PageHeader, Spinner, Thumb, cx, useToast } from "@/components/ui";
import { Cylinder } from "@/components/cylinder";

const OBJECTIVES = [["SALES", "Drive sales"], ["AWARENESS", "Awareness"], ["MAINTENANCE_REMINDER", "Maintenance reminder"], ["LAUNCH", "Launch"]] as const;
const TONES = [["CALM_PREMIUM", "Calm, premium"], ["FRIENDLY", "Friendly"], ["TECHNICAL", "Technical"], ["FESTIVE", "Festive"]] as const;
const LANGS = ["English", "Hindi", "Hinglish", "Malayalam", "Tamil"];

function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(false);
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/85 p-6" role="dialog" aria-modal onClick={onClose} onKeyDown={(e) => e.key === "Escape" && onClose()} tabIndex={-1}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Creative preview" onClick={(e) => { e.stopPropagation(); setZoom(!zoom); }} className={cx("max-h-full rounded-xl transition-transform duration-300", zoom ? "scale-150 cursor-zoom-out" : "cursor-zoom-in")} />
    </div>
  );
}

function CampaignEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const toast = useToast();
  const { data: c, loading } = useLiveDoc<any>(doc(db, "campaigns", id), [id]);
  const ig = useLiveDoc<any>(doc(db, "socialPosts", `${id}_instagram`), [id]);
  const wa = useLiveDoc<any>(doc(db, "socialPosts", `${id}_whatsapp_status`), [id]);
  const story = useLiveDoc<any>(doc(db, "socialPosts", `${id}_instagram_story`), [id]);
  const [draft, setDraft] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<"feed" | "status">("feed");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const copy = draft ?? c?.copy;
  const locked = c?.status === "PUBLISHED";

  async function act(name: string, fn: () => Promise<any>, ok: string) {
    setBusy(name);
    try { const r = await fn(); toast("good", typeof ok === "string" ? ok : String(r)); return r; }
    catch (e: any) { toast("bad", e.message); } finally { setBusy(null); }
  }

  return (
    <Drawer open onClose={onClose} title={c ? c.productName : "Campaign"} wide>
      {loading || !c ? <Spinner /> : (
        <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
          <div>
            <div className="mb-3 flex rounded-full border border-line p-1 text-xs">
              {(["feed", "status"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={cx("flex-1 rounded-full py-1.5 font-semibold", view === v ? "bg-aqua text-ink" : "text-mist")}>{v === "feed" ? "Instagram 4:5" : "Status 9:16"}</button>)}
            </div>
            <button className="group relative block w-full overflow-hidden rounded-2xl" onClick={() => setLightbox(view === "feed" ? c.creative.feedUrl : c.creative.statusUrl)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={c.creative.version + view} src={view === "feed" ? c.creative.feedUrl : c.creative.statusUrl} alt="Creative" className="reveal-img w-full" />
              <span className="absolute right-3 top-3 rounded-full bg-black/60 p-2 opacity-0 transition group-hover:opacity-100"><ZoomIn className="size-4" /></span>
            </button>
            <div className="mt-3 space-y-1.5 text-xs text-mist">
              <p>Version {c.creative.version} · background: <b className="text-porcelain">{c.creative.backgroundSource === "gemini-image" ? "AI-generated (Gemini)" : c.creative.backgroundSource === "cloudflare-ai" ? "AI-generated (Cloudflare FLUX)" : "procedural (no image AI available)"}</b></p>
              <p>Product photo: unaltered catalogue image · text rendered by PURORA, not the image model</p>
              <p>Hosted on {c.creative.host === "cloudinary" ? "Cloudinary" : "PURORA (Firestore fallback)"}</p>
              {c.creative.backgroundError && <p className="text-warn">Image AI error: {c.creative.backgroundError}</p>}
            </div>
            {c.versions?.length > 1 && (
              <div className="mt-4"><p className="mb-2 text-xs font-bold uppercase tracking-[.18em] text-dim">Versions</p>
                <div className="flex gap-2 overflow-x-auto">{c.versions.map((v: any) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={v.version} src={v.feedUrl} alt={`Version ${v.version}`} onClick={() => setLightbox(v.feedUrl)} className={cx("h-20 cursor-zoom-in rounded-lg border", v.version === c.creative.version ? "border-aqua" : "border-line")} />
                ))}</div>
              </div>
            )}
          </div>
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={c.status === "PUBLISHED" ? "good" : c.status === "APPROVED" ? "info" : "neutral"}>{c.status}</Badge>
              <Badge tone={c.copySource === "gemini" ? "live" : "neutral"} icon={false}>{c.copySource === "gemini" ? "Copy: Gemini" : c.copySource === "edited" ? "Copy: edited" : "Copy: catalogue template"}</Badge>
              <span className="flex items-center gap-1 text-xs text-mist"><ShieldCheck className="size-3.5 text-good" /> Claim guardrail passed</span>
            </div>
            {c.copyError && <p className="text-xs text-warn">AI note: {c.copyError}</p>}
            {c.selectionReason && <p className="rounded-xl border border-line/60 p-3 text-xs text-mist"><b className="text-porcelain">Why this product:</b> {c.selectionReason}</p>}
            <Field label="Headline"><input disabled={locked} className={inputCls} value={copy.headline} onChange={(e) => setDraft({ ...copy, headline: e.target.value })} /></Field>
            <Field label="Subline"><input disabled={locked} className={inputCls} value={copy.subline} onChange={(e) => setDraft({ ...copy, subline: e.target.value })} /></Field>
            <Field label="Caption"><textarea disabled={locked} rows={7} className={inputCls} value={copy.caption} onChange={(e) => setDraft({ ...copy, caption: e.target.value })} /></Field>
            <Field label="Hashtags" hint="Space-separated, without #"><input disabled={locked} className={inputCls} value={copy.hashtags.join(" ")} onChange={(e) => setDraft({ ...copy, hashtags: e.target.value.split(/\s+/).filter(Boolean) })} /></Field>
            <Field label="Call to action"><input disabled={locked} className={inputCls} value={copy.cta} onChange={(e) => setDraft({ ...copy, cta: e.target.value })} /></Field>
            {!locked && (
              <div className="flex flex-wrap gap-2">
                <Button variant="ghost" disabled={!draft} loading={busy === "save"} onClick={() => act("save", () => api(`/api/v1/growth/campaigns/${id}`, { method: "PATCH", body: { headline: copy.headline, subline: copy.subline, caption: copy.caption, hashtags: copy.hashtags, cta: copy.cta } }).then(() => setDraft(null)), "Copy saved and re-validated. Regenerate the creative to update the image text.")}>Save copy</Button>
                <Button variant="ghost" loading={busy === "regen"} onClick={() => act("regen", () => api(`/api/v1/growth/campaigns/${id}/regenerate`, { body: {} }), "New creative version rendered.")}><RefreshCw className="size-4" /> Regenerate creative</Button>
                {c.status === "DRAFT" && <Button loading={busy === "approve"} onClick={() => act("approve", () => api(`/api/v1/growth/campaigns/${id}`, { method: "PATCH", body: { approve: true } }), "Approved.")}><Check className="size-4" /> Approve</Button>}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Instagram className="size-4 text-lavender" /> Instagram</p>
                <p className="text-xs text-mist">{ig.data ? `${ig.data.status.replaceAll("_", " ").toLowerCase()}${ig.data.publishedAt ? ` · ${dateTime(ig.data.publishedAt)}` : ""}` : "Not published"}</p>
                {ig.data?.error && <p className="mt-1 text-xs text-bad">{ig.data.error}</p>}
                {ig.data?.permalink && <a className="mt-1 block text-xs text-aqua hover:underline" href={ig.data.permalink} target="_blank" rel="noreferrer">View post</a>}
                {ig.data?.status !== "PUBLISHED" && <Button size="sm" className="mt-3" disabled={c.status === "DRAFT"} loading={busy === "ig"} onClick={() => act("ig", () => api(`/api/v1/growth/campaigns/${id}/publish`, { body: { platform: "instagram" } }).then((r) => r.status), "Instagram request finished — see status.")}>Publish now</Button>}
              </Card>
              <Card className="p-4">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Instagram className="size-4 text-apricot" /> Instagram story</p>
                <p className="text-xs text-mist">{story.data ? `${story.data.status.replaceAll("_", " ").toLowerCase()}${story.data.publishedAt ? ` · ${dateTime(story.data.publishedAt)}` : ""}` : "Not published"}</p>
                {story.data?.error && <p className="mt-1 text-xs text-bad">{story.data.error}</p>}
                {story.data?.status !== "PUBLISHED" && <Button size="sm" className="mt-3" disabled={c.status === "DRAFT"} loading={busy === "story"} onClick={() => act("story", () => api(`/api/v1/growth/campaigns/${id}/publish`, { body: { platform: "instagram_story" } }).then((r) => r.status), "Story request finished — see status.")}>Post story</Button>}
              </Card>
              <Card className="p-4">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><MessageCircle className="size-4 text-good" /> WhatsApp Status</p>
                <p className="text-xs text-mist">{wa.data ? `${wa.data.status.toLowerCase()}${wa.data.sharedAt ? ` · ${dateTime(wa.data.sharedAt)}` : ""}` : "Not prepared"}</p>
                <p className="mt-1 text-xs text-dim">Posted from the Android app: Studio → WhatsApp Status (one tap, then confirm).</p>
                {!wa.data && <Button size="sm" className="mt-3" disabled={c.status === "DRAFT"} loading={busy === "wa"} onClick={() => act("wa", () => api(`/api/v1/growth/campaigns/${id}/publish`, { body: { platform: "whatsapp_status" } }), "Ready — share it from the PURORA Android app.")}>Prepare for Status</Button>}
              </Card>
            </div>
          </div>
        </div>
      )}
      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
    </Drawer>
  );
}

export default function GrowthStudio() {
  const toast = useToast();
  const opps = useApi<any[]>("/api/v1/growth/opportunities?days=30");
  const products = useLive<any>(useMemo(() => query(collection(db, "products"), where("businessId", "==", BUSINESS_ID), where("active", "==", true)), []), []);
  const campaigns = useLive<any>(useMemo(() => query(collection(db, "campaigns"), where("businessId", "==", BUSINESS_ID), orderBy("createdAt", "desc"), limit(30)), []), []);
  const [form, setForm] = useState({ productId: "", platform: "instagram", objective: "SALES", tone: "CALM_PREMIUM", language: "English", audience: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<any>(null);
  const marketable = products.data.filter((p) => ["ro", "uv", "uf", "multi", "dispenser", "kit"].includes(p.category)).sort((a, b) => Number(b.featured) - Number(a.featured));

  async function generate() {
    if (!form.productId) return toast("bad", "Choose a product from the carousel or the list.");
    setBusy("gen");
    try {
      const c = await api("/api/v1/growth/campaigns", { body: { ...form, audience: form.audience || undefined } });
      toast("good", "Draft ready. Review the copy and creative.");
      setOpen(c.id);
    } catch (e: any) { toast("bad", e.message); } finally { setBusy(null); }
  }

  return (
    <>
      <PageHeader eyebrow="Growth" title="Growth Studio">
        <Button variant="lime" loading={busy === "daily"} onClick={async () => {
          setBusy("daily");
          try { const r = await api("/api/v1/growth/run-daily", { body: {} }); toast("good", r.skipped ? `Today's campaign already ran (${r.day}). It won't post twice.` : `Daily campaign created — Instagram: ${r.instagram?.status}, WhatsApp: ${r.whatsapp?.status}.`); if (r.campaignId) setOpen(r.campaignId); }
          catch (e: any) { toast("bad", e.message); } finally { setBusy(null); }
        }}><Play className="size-4" /> Run today's automation</Button>
      </PageHeader>

      <section className="mb-10">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-xl font-semibold">Opportunities</h2>
          <span className="text-xs text-dim">Rule-based, from real orders, stock and publishing history · last 30 days</span>
        </div>
        {opps.loading ? <Spinner label="Reading the business" /> : opps.error ? <ErrorNote error={opps.error} onRetry={opps.reload} /> : !opps.data?.length ? (
          <Card className="p-6 text-sm text-mist">No evidence-backed opportunities yet. They appear once there are enough orders and posts to compare.</Card>
        ) : (
          <Cylinder label="Marketing opportunities" items={opps.data} cardWidth={280} cardHeight={260} onSelect={(o) => setExpanded(o)}
            render={(o: any, active) => (
              <div className={cx("flex h-full flex-col rounded-2xl border p-5 backdrop-blur", active ? "border-lime/50 bg-[#1d2a22]/95 shadow-[0_30px_80px_-30px_rgba(215,243,106,.35)]" : "border-line bg-graphite/90")}>
                <Badge tone={o.action === "RESTOCK" ? "warn" : "live"} icon={false}>{o.kind.replaceAll("_", " ").toLowerCase()}</Badge>
                <p className="mt-3 font-display text-lg font-semibold leading-snug">{o.title}</p>
                <p className="mt-2 line-clamp-3 text-sm text-mist">{o.reason}</p>
                <p className="mt-auto text-xs text-aqua">{active ? "Click to see the evidence →" : ""}</p>
              </div>
            )} />
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
        <Card className="reveal p-6">
          <h2 className="mb-1 flex items-center gap-2 font-display text-xl font-semibold"><Wand2 className="size-5 text-lavender" /> Campaign builder</h2>
          <p className="mb-5 text-sm text-mist">Copy is generated from the product's catalogue record and checked for unsupported claims before you see it.</p>
          {products.loading ? <Spinner /> : (
            <Cylinder label="Choose a product" items={marketable} cardWidth={180} cardHeight={230}
              onSelect={(p: any) => setForm((f) => ({ ...f, productId: p.id }))}
              render={(p: any, active) => (
                <div className={cx("h-full overflow-hidden rounded-2xl border bg-graphite", form.productId === p.id ? "border-lime" : active ? "border-aqua/60" : "border-line")}>
                  <Thumb p={p} size={180} className="!h-[150px] !w-full rounded-none" />
                  <div className="p-3"><p className="truncate text-sm font-semibold">{p.name}</p><p className="text-xs text-mist">{formatINR(retailUnitPrice(p))} · {p.stock} in stock</p></div>
                </div>
              )} />
          )}
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <Field label="Product"><select className={inputCls} value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}><option value="">Choose…</option>{marketable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Platform"><select className={inputCls} value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}><option value="instagram">Instagram</option><option value="whatsapp_status">WhatsApp Status</option></select></Field>
            <Field label="Objective"><select className={inputCls} value={form.objective} onChange={(e) => setForm({ ...form, objective: e.target.value })}>{OBJECTIVES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Tone"><select className={inputCls} value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })}>{TONES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Language"><select className={inputCls} value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>{LANGS.map((l) => <option key={l}>{l}</option>)}</select></Field>
            <Field label="Audience (optional)"><input className={inputCls} value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} placeholder="e.g. families on borewell water" /></Field>
          </div>
          <Button className="mt-5" loading={busy === "gen"} onClick={generate}><Sparkles className="size-4" /> Generate draft</Button>
          {busy === "gen" && <p className="mt-3 text-xs text-mist">Writing copy, checking claims, painting a background and composing two formats — this takes 10–40 seconds.</p>}
        </Card>

        <Card className="reveal p-6">
          <h2 className="mb-4 font-display text-xl font-semibold">Campaigns</h2>
          {campaigns.loading ? <Spinner /> : campaigns.data.length === 0 ? <Empty title="No campaigns yet" body="Generate one, or run today's automation." /> : (
            <ul className="scrollbar-thin max-h-[640px] space-y-2 overflow-y-auto">
              {campaigns.data.map((c) => (
                <li key={c.id}>
                  <button onClick={() => setOpen(c.id)} className={cx("flex w-full items-center gap-3 rounded-xl border border-line/60 p-2.5 text-left transition hover:border-aqua/40", campaigns.fresh.has(c.id) && "row-new")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={c.creative?.feedUrl} alt="" className="h-16 w-[52px] rounded-lg bg-panel object-cover" />
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{c.productName}</p><p className="text-xs text-mist">{c.source === "daily" ? "Daily automation" : "Studio"} · {ago(c.createdAt)}</p></div>
                    <Badge tone={c.status === "PUBLISHED" ? "good" : c.status === "APPROVED" ? "info" : "neutral"}>{c.status.toLowerCase()}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {expanded && (
        <Drawer open onClose={() => setExpanded(null)} title={expanded.title}>
          <div className="space-y-5 text-sm">
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-dim">Recommendation</p><p className="mt-1 text-base">{expanded.recommendation}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-dim">Why</p><p className="mt-1">{expanded.reason}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-dim">Evidence · {expanded.timeRange}</p><ul className="mt-2 space-y-1.5">{expanded.evidence.map((e: string) => <li key={e} className="flex gap-2"><span className="text-aqua">•</span>{e}</li>)}</ul></div>
            <div className="rounded-xl border border-warn/30 bg-warn/5 p-3 text-xs text-warn">Limitations: {expanded.limitations}</div>
            {expanded.productId && expanded.action === "CREATE_CAMPAIGN" && <Button onClick={() => { setForm((f) => ({ ...f, productId: expanded.productId, objective: expanded.kind === "MAINTENANCE_DEMAND" ? "MAINTENANCE_REMINDER" : "SALES" })); setExpanded(null); }}>Use in campaign builder</Button>}
          </div>
        </Drawer>
      )}
      {open && <CampaignEditor id={open} onClose={() => setOpen(null)} />}
    </>
  );
}
