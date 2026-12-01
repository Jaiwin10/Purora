import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Camera, MessageCircle, Sparkles } from "lucide-react-native";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { api } from "@/lib/api";
import { shareToInstagram, shareToWhatsAppStatus, type WhatsAppApp } from "@/lib/share";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { useTheme } from "@/providers/theme";
import { Screen } from "@/ui/screen";
import { Badge, Button, Card, Chip, Input, Row, Skeleton, Text } from "@/ui/primitives";
import { palette } from "@/ui/tokens";

/**
 * Admin "Studio": the Android control room for marketing.
 * Instagram posts and Stories publish automatically once a token is connected (verified and stored server-side);
 * without one, the buttons open Instagram with the image and copy the caption. WhatsApp has no Status API, so
 * "WhatsApp Status" opens WhatsApp on "My status" with today's image and caption — one tap to send — and the
 * admin confirms. Live state comes from Firestore (admin-readable docs); every write goes through the API.
 */
const PLATFORMS = ["instagram", "instagram_story", "whatsapp_status"] as const;
const LABEL: Record<string, string> = { instagram: "Instagram post", instagram_story: "Instagram story", whatsapp_status: "WhatsApp Status" };
const SHORT: Record<string, string> = { instagram: "Post", instagram_story: "Story", whatsapp_status: "Status" };
type Tone = "good" | "warn" | "bad" | "info" | "neutral";
const toneOf = (s?: string): Tone => (s === "PUBLISHED" || s === "SHARED" ? "good" : s === "FAILED" ? "bad" : s === "NOT_CONFIGURED" ? "warn" : s ? "info" : "neutral");
const WA_APP_KEY = "purora.studio.whatsappApp";
type Pending = { campaignId: string; platform: (typeof PLATFORMS)[number] } | null;
const nice = (s?: string) => (s ? s.toLowerCase().replaceAll("_", " ") : "not sent");
const ms = (t: any): number => t?.toMillis?.() ?? 0;

type Note = { ok: boolean; text: string } | null;
function useActions() {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const run = async (key: string, fn: () => Promise<any>, done?: (r: any) => string) => {
    setBusy(key);
    setNote(null);
    try {
      const r = await fn();
      if (done) setNote({ ok: true, text: done(r) });
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };
  return { busy, note, run };
}
type Actions = ReturnType<typeof useActions>;

function Head({ icon, title, badge }: { icon: React.ReactNode; title: string; badge?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between" }}>
      <Row gap={10}>{icon}<Text variant="heading">{title}</Text></Row>
      {badge}
    </Row>
  );
}

function InstagramCard({ st, a }: { st: any; a: Actions }) {
  const [token, setToken] = useState("");
  const connected = !!st?.account;
  return (
    <Card style={{ gap: 12 }}>
      <Head icon={<Camera size={20} color={palette.apricot} />} title="Instagram" badge={<Badge label={connected ? `@${st.account}` : "Not connected"} tone={connected ? "good" : "warn"} />} />
      {connected ? (
        <>
          <Text variant="caption" tone="muted">The daily post and Story publish automatically at 10:00 IST. You can also post any time below.{st?.lastResult === "ERROR" && st?.lastDetail ? `\nLast problem: ${st.lastDetail}` : ""}</Text>
          <Button small variant="ghost" title="Disconnect Instagram" loading={a.busy === "ig-off"} onPress={() => a.run("ig-off", () => api("/api/v1/admin/instagram", { method: "DELETE" }), () => "Instagram disconnected.")} />
        </>
      ) : (
        <>
          <Text variant="caption" tone="muted">Connect once for automatic daily posts and Stories: paste an access token from Meta for Developers → your app → Instagram → API setup → Generate token. PURORA checks it with Instagram and keeps it on the server only. Until then, the post buttons open Instagram with the image and copy the caption for you.</Text>
          <Input label="Instagram access token" value={token} onChangeText={setToken} secure autoCapitalize="none" autoCorrect={false} placeholder="IGAA…" />
          <Button title="Connect Instagram" variant="signal" disabled={token.trim().length < 40} loading={a.busy === "ig-on"}
            onPress={() => a.run("ig-on", () => api("/api/v1/admin/instagram", { method: "POST", body: { accessToken: token.trim() } }), (r) => { setToken(""); return `Connected as @${r.username}.`; })} />
        </>
      )}
    </Card>
  );
}

function WhatsAppCard({ app, setApp, last }: { app: WhatsAppApp; setApp: (a: WhatsAppApp) => void; last?: any }) {
  return (
    <Card style={{ gap: 12 }}>
      <Head icon={<MessageCircle size={20} color={palette.lime} />} title="WhatsApp Status" badge={<Badge label={last?.status === "SHARED" ? "Shared" : last ? "Ready to share" : "Nothing ready"} tone={last?.status === "SHARED" ? "good" : last ? "info" : "neutral"} />} />
      <Text variant="caption" tone="muted">WhatsApp has no official way to post Status automatically, so PURORA prepares it for you: each day you get a notification, tap “WhatsApp Status” above, and WhatsApp opens on My status with today's image and caption — just press Send. No server, no extra setup.</Text>
      <Text variant="label" tone="dim">Post with</Text>
      <Row gap={8}>
        <Chip label="WhatsApp" active={app === "whatsapp"} onPress={() => setApp("whatsapp")} />
        <Chip label="WhatsApp Business" active={app === "business"} onPress={() => setApp("business")} />
      </Row>
      <Text variant="caption" tone="dim">Pick the app that has the number you want the Status on. If WhatsApp shows a contact list instead, choose “My status” at the top.</Text>
    </Card>
  );
}

function TodayCard({ c, posts, a, igConnected, waApp, onShared }: { c: any; posts: any[]; a: Actions; igConnected: boolean; waApp: WhatsAppApp; onShared: (p: Pending) => void }) {
  if (!c) {
    return (
      <Card style={{ gap: 12 }}>
        <Head icon={<Sparkles size={20} color={palette.lavender} />} title="Today's post" />
        <Text variant="caption" tone="muted">No campaign yet. The daily automation picks a product, writes the copy with AI and renders the post and Story images.</Text>
        <Button title="Run today's automation" variant="signal" loading={a.busy === "daily"} onPress={() => a.run("daily", () => api("/api/v1/growth/run-daily", { method: "POST" }), (r) => (r.skipped ? "Today's campaign already ran." : "Today's campaign is ready."))} />
      </Card>
    );
  }
  const status = (k: string) => posts.find((p) => p.campaignId === c.id && p.platform === k)?.status as string | undefined;
  const caption = `${c.copy?.caption ?? ""}${c.copy?.hashtags?.length ? `\n\n${c.copy.hashtags.join(" ")}` : ""}`.trim();
  const statusCaption = `${c.copy?.headline ?? ""}\n${c.copy?.subline ?? ""}`.trim();
  const viaApi = (k: "instagram" | "instagram_story") => a.run(k, () => api(`/api/v1/growth/campaigns/${c.id}/publish`, { method: "POST", body: { platform: k } }), (r) => `${LABEL[k]}: ${nice(r.status)}${r.error ? ` — ${r.error}` : ""}`);
  const byHand = (k: (typeof PLATFORMS)[number]) =>
    a.run(k, async () => {
      if (k === "whatsapp_status") await shareToWhatsAppStatus(c.creative.statusUrl, statusCaption, waApp);
      else await shareToInstagram(k === "instagram" ? c.creative.feedUrl : c.creative.statusUrl, k === "instagram" ? caption : c.copy?.headline ?? "");
      onShared({ campaignId: c.id, platform: k });
    }, () => (k === "whatsapp_status" ? "WhatsApp opened with today's Status — press Send there, then confirm below." : `Instagram opened — choose ${k === "instagram" ? "Feed" : "Story"}${k === "instagram" ? " and paste the caption (it's copied)" : ""}, then confirm below.`));
  const done = (k: string) => ["PUBLISHED", "SHARED"].includes(status(k) ?? "");
  return (
    <Card style={{ gap: 12 }}>
      <Head icon={<Sparkles size={20} color={palette.lavender} />} title="Latest campaign" badge={<Badge label={nice(c.status)} tone={c.status === "DRAFT" ? "warn" : c.status === "PUBLISHED" ? "good" : "info"} />} />
      <Row gap={10} style={{ alignItems: "flex-start" }}>
        <Image source={{ uri: c.creative?.feedUrl }} style={{ flex: 64, aspectRatio: 4 / 5, borderRadius: 14 }} contentFit="cover" transition={200} accessibilityLabel="Instagram post creative" />
        <Image source={{ uri: c.creative?.statusUrl }} style={{ flex: 45, aspectRatio: 9 / 16, borderRadius: 14 }} contentFit="cover" transition={200} accessibilityLabel="Story and Status creative" />
      </Row>
      <View style={{ gap: 2 }}>
        <Text variant="bodyBold">{c.copy?.headline}</Text>
        <Text variant="caption" tone="muted">{c.productName}{c.day ? ` · ${c.day}` : ""}</Text>
      </View>
      <Row gap={6} style={{ flexWrap: "wrap" }}>{PLATFORMS.map((k) => <Badge key={k} label={`${SHORT[k]} · ${nice(status(k))}`} tone={toneOf(status(k))} />)}</Row>
      {c.status === "DRAFT" ? (
        <Button title="Approve campaign" variant="signal" loading={a.busy === "approve"} onPress={() => a.run("approve", () => api(`/api/v1/growth/campaigns/${c.id}`, { method: "PATCH", body: { approve: true } }), () => "Approved — ready to post.")} />
      ) : (
        <>
          <Button title="WhatsApp Status" variant="signal" icon={<MessageCircle size={18} color={palette.ink} />} loading={a.busy === "whatsapp_status"} onPress={() => byHand("whatsapp_status")} />
          <Row gap={8}>
            <Button style={{ flex: 1 }} small variant="secondary" title={igConnected ? "Post to Instagram" : "Share to Instagram"} loading={a.busy === "instagram"} disabled={done("instagram")} onPress={() => (igConnected ? viaApi("instagram") : byHand("instagram"))} />
            <Button style={{ flex: 1 }} small variant="secondary" title={igConnected ? "Post story" : "Share story"} loading={a.busy === "instagram_story"} disabled={done("instagram_story")} onPress={() => (igConnected ? viaApi("instagram_story") : byHand("instagram_story"))} />
          </Row>
        </>
      )}
      <Button small variant="ghost" title="Run today's automation" loading={a.busy === "daily"} onPress={() => a.run("daily", () => api("/api/v1/growth/run-daily", { method: "POST" }), (r) => (r.skipped ? "Today's campaign already ran — it never runs twice a day." : `Today's campaign: Instagram ${nice(r.instagram?.status)}, story ${nice(r.instagramStory?.status)}, WhatsApp ${nice(r.whatsapp?.status)}.`))} />
    </Card>
  );
}

function Confirm({ p, a, clear }: { p: NonNullable<Pending>; a: Actions; clear: () => void }) {
  return (
    <Card style={{ gap: 10, borderColor: palette.lime }}>
      <Text variant="bodyBold">Did you post it to {LABEL[p.platform]}?</Text>
      <Row gap={8}>
        <Button style={{ flex: 1 }} small variant="signal" title="Yes, posted" loading={a.busy === "confirm"} onPress={() => a.run("confirm", async () => { await api(`/api/v1/growth/campaigns/${p.campaignId}/shared`, { method: "POST", body: { platform: p.platform } }); clear(); }, () => `${LABEL[p.platform]} marked as shared.`)} />
        <Button style={{ flex: 1 }} small variant="ghost" title="Not yet" onPress={clear} />
      </Row>
    </Card>
  );
}

function History({ posts, a }: { posts: any[]; a: Actions }) {
  if (!posts.length) return null;
  return (
    <Card style={{ gap: 10 }}>
      <Text variant="label" tone="dim">Recent publishing</Text>
      {posts.slice(0, 8).map((p) => (
        <View key={p.id} style={{ gap: 4 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Text variant="bodyBold" style={{ flex: 1 }} numberOfLines={1}>{LABEL[p.platform] ?? p.platform}</Text>
            <Badge label={nice(p.status)} tone={toneOf(p.status)} />
          </Row>
          <Text variant="caption" tone="muted" numberOfLines={1}>{p.productName}</Text>
          {p.error ? <Text variant="caption" tone="bad" numberOfLines={2}>{p.error}</Text> : null}
          {p.permalink ? <Text variant="caption" tone="accent" numberOfLines={1}>{p.permalink}</Text> : null}
          {p.platform !== "whatsapp_status" && ["FAILED", "NOT_CONFIGURED"].includes(p.status) && (
            <Button small variant="ghost" title="Retry" loading={a.busy === `retry-${p.id}`} onPress={() => a.run(`retry-${p.id}`, () => api(`/api/v1/growth/posts/${p.id}/retry`, { method: "POST" }), (r) => `Retry: ${nice(r.status)}${r.error ? ` — ${r.error}` : ""}`)} />
          )}
        </View>
      ))}
    </Card>
  );
}

export function Studio() {
  const a = useActions();
  const [pending, setPending] = useState<Pending>(null);
  const [waApp, setWaApp] = useState<WhatsAppApp>("whatsapp");
  useEffect(() => {
    AsyncStorage.getItem(WA_APP_KEY).then((v) => v === "business" && setWaApp("business")).catch(() => undefined);
  }, []);
  const chooseApp = (v: WhatsAppApp) => {
    setWaApp(v);
    AsyncStorage.setItem(WA_APP_KEY, v).catch(() => undefined);
  };
  const igRef = useMemo(() => doc(db, "integrationStatus", "instagram"), []);
  const ig = useLiveDoc<any>(igRef, []);
  const cq = useMemo(() => query(collection(db, "campaigns"), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(1)), []);
  const pq = useMemo(() => query(collection(db, "socialPosts"), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(15)), []);
  const campaigns = useLive<any>(cq, []);
  const posts = useLive<any>(pq, []);
  const loading = ig.loading || campaigns.loading;
  return (
    <Screen ambient="intro" bottomInset={90}>
      <View style={{ marginBottom: 18, gap: 4 }}>
        <Row gap={10}><Sparkles size={24} color={palette.lavender} /><Text variant="title">Studio</Text></Row>
        <Text variant="body" tone="muted">Today's Instagram post, Story and WhatsApp Status — ready in one tap.</Text>
      </View>
      {a.note && (
        <Card style={{ marginBottom: 12, borderColor: a.note.ok ? palette.aqua : palette.apricot }}>
          <Text variant="caption" tone={a.note.ok ? "good" : "bad"}>{a.note.text}</Text>
        </Card>
      )}
      {loading ? (
        <View style={{ gap: 12 }}><Skeleton h={160} r={20} /><Skeleton h={140} r={20} /><Skeleton h={300} r={20} /></View>
      ) : (
        <View style={{ gap: 12 }}>
          {pending && <Confirm p={pending} a={a} clear={() => setPending(null)} />}
          <TodayCard c={campaigns.data[0] ?? null} posts={posts.data} a={a} igConnected={!!ig.data?.account} waApp={waApp} onShared={setPending} />
          <InstagramCard st={ig.data} a={a} />
          <WhatsAppCard app={waApp} setApp={chooseApp} last={posts.data.find((p) => p.platform === "whatsapp_status" && p.campaignId === campaigns.data[0]?.id)} />
          <History posts={posts.data} a={a} />
        </View>
      )}
    </Screen>
  );
}
