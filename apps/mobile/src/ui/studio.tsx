import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import * as Clipboard from "expo-clipboard";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Camera, Copy, MessageCircle, Sparkles } from "lucide-react-native";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { api } from "@/lib/api";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { useTheme } from "@/providers/theme";
import { Screen } from "@/ui/screen";
import { Badge, Button, Card, Input, Row, Skeleton, Text } from "@/ui/primitives";
import { palette } from "@/ui/tokens";

/**
 * Admin "Studio": the Android control room for marketing automation.
 * Connect Instagram (token verified and stored server-side), link the WhatsApp Status number with a
 * pairing code (served by the WAHA relay), preview today's creatives and publish them on demand.
 * All state is live from Firestore (admin-readable docs); every action goes through the API.
 */
const PLATFORMS = ["instagram", "instagram_story", "whatsapp_status"] as const;
const LABEL: Record<string, string> = { instagram: "Instagram post", instagram_story: "Instagram story", whatsapp_status: "WhatsApp Status" };
const SHORT: Record<string, string> = { instagram: "Post", instagram_story: "Story", whatsapp_status: "Status" };
type Tone = "good" | "warn" | "bad" | "info" | "neutral";
const toneOf = (s?: string): Tone => (s === "PUBLISHED" ? "good" : s === "FAILED" || s === "EXPIRED" ? "bad" : s === "NOT_CONFIGURED" ? "warn" : s ? "info" : "neutral");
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

function useNow(every = 15_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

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
          <Text variant="caption" tone="muted">Paste an access token from Meta for Developers → your app → Instagram → API setup → Generate token. PURORA checks it with Instagram and keeps it on the server only.</Text>
          <Input label="Instagram access token" value={token} onChangeText={setToken} secure autoCapitalize="none" autoCorrect={false} placeholder="IGAA…" />
          <Button title="Connect Instagram" variant="signal" disabled={token.trim().length < 40} loading={a.busy === "ig-on"}
            onPress={() => a.run("ig-on", () => api("/api/v1/admin/instagram", { method: "POST", body: { accessToken: token.trim() } }), (r) => { setToken(""); return `Connected as @${r.username}.`; })} />
        </>
      )}
    </Card>
  );
}

function WhatsAppCard({ st, a, now }: { st: any; a: Actions; now: number }) {
  const { theme } = useTheme();
  const [phone, setPhone] = useState("");
  const online = !!st?.lastHeartbeatAt && now - ms(st.lastHeartbeatAt) < 5 * 60_000;
  const working = st?.sessionStatus === "WORKING";
  const p = st?.pairing;
  const fresh = !!p && (!p.requestedAt || now - ms(p.requestedAt) < 10 * 60_000);
  const waiting = fresh && ["REQUESTED", "WAITING_FOR_CODE"].includes(p.state);
  const code = fresh && p.state === "CODE_READY" && !working ? (p.code as string) : null;
  const badge = !st?.lastHeartbeatAt ? <Badge label="Server not set up" tone="warn" /> : !online ? <Badge label="Server offline" tone="bad" /> : working ? <Badge label={`Linked ${st.connectedNumberMasked ?? ""}`} tone="good" /> : <Badge label="No number linked" tone="warn" />;
  return (
    <Card style={{ gap: 12 }}>
      <Head icon={<MessageCircle size={20} color={palette.lime} />} title="WhatsApp Status" badge={badge} />
      {!online && (
        <Text variant="caption" tone="muted">{st?.lastHeartbeatAt ? "The WhatsApp server hasn't reported in for a few minutes. It reconnects on its own after a restart." : "Waiting for the WhatsApp server (Oracle Cloud) to report in. It checks in automatically once it's running."}</Text>
      )}
      {online && working && (
        <>
          <Text variant="caption" tone="muted">{st.pushName ? `${st.pushName} · ` : ""}Today's Status is posted automatically after the daily campaign. Engine {st.engine ?? "WAHA"}{st.wahaVersion ? ` ${st.wahaVersion}` : ""}.</Text>
          <Button small variant="ghost" title="Unlink this number" loading={a.busy === "wa-off"} onPress={() => a.run("wa-off", () => api("/api/v1/admin/whatsapp", { method: "POST", body: { action: "unlink" } }), () => "Unlinking… the server logs the number out within a minute.")} />
        </>
      )}
      {online && !working && (
        <>
          {code ? (
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 16, borderRadius: 18, backgroundColor: theme.surfaceAlt, borderWidth: 1, borderColor: theme.line }}>
              <Text variant="label" tone="dim">Pairing code for {p.phoneMasked}</Text>
              <Text variant="display" selectable style={{ letterSpacing: 3 }}>{code}</Text>
              <Button small variant="secondary" title="Copy code" icon={<Copy size={16} color={theme.text} />} onPress={() => Clipboard.setStringAsync(code.replace(/-/g, ""))} />
            </View>
          ) : null}
          {code ? (
            <Text variant="caption">On the secondary phone open WhatsApp → Settings → Linked devices → Link a device → “Link with phone number instead”, then type this code. It expires in about 2 minutes — ask for a new one if it does.</Text>
          ) : (
            <Text variant="caption" tone="muted">Link the spare WhatsApp number that will post the daily Status. You'll get an 8-character code to type into WhatsApp on that phone.</Text>
          )}
          {fresh && p.state === "FAILED" && p.error ? <Text variant="caption" tone="bad">{p.error}</Text> : null}
          <Input label="Secondary WhatsApp number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" placeholder="91 98765 43210" hint="Include the country code. A 10-digit number is treated as Indian (+91)." />
          <Button title={waiting ? "Getting a code from WhatsApp…" : code ? "Get a new code" : "Get pairing code"} variant="signal" disabled={phone.replace(/\D/g, "").length < 10 || waiting} loading={a.busy === "wa-pair" || waiting}
            onPress={() => a.run("wa-pair", () => api("/api/v1/admin/whatsapp", { method: "POST", body: { action: "pair", phoneNumber: phone } }), () => "Request sent. The code appears here in a few seconds.")} />
        </>
      )}
    </Card>
  );
}

function TodayCard({ c, posts, a }: { c: any; posts: any[]; a: Actions }) {
  if (!c) {
    return (
      <Card style={{ gap: 12 }}>
        <Head icon={<Sparkles size={20} color={palette.lavender} />} title="Today's post" />
        <Text variant="caption" tone="muted">No campaign yet. The daily automation picks a product, writes the copy with AI, renders the post and Story, and publishes them.</Text>
        <Button title="Run today's automation" variant="signal" loading={a.busy === "daily"} onPress={() => a.run("daily", () => api("/api/v1/growth/run-daily", { method: "POST" }), (r) => (r.skipped ? "Today's campaign already ran." : `Created today's campaign for ${r.selection?.productName ?? "a product"}.`))} />
      </Card>
    );
  }
  const status = (k: string) => posts.find((p) => p.campaignId === c.id && p.platform === k)?.status as string | undefined;
  const publish = (k: (typeof PLATFORMS)[number]) => a.run(k, () => api(`/api/v1/growth/campaigns/${c.id}/publish`, { method: "POST", body: { platform: k } }), (r) => `${LABEL[k]}: ${nice(r.status)}${r.error ? ` — ${r.error}` : ""}`);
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
        <Button title="Approve campaign" variant="signal" loading={a.busy === "approve"} onPress={() => a.run("approve", () => api(`/api/v1/growth/campaigns/${c.id}`, { method: "PATCH", body: { approve: true } }), () => "Approved — ready to publish.")} />
      ) : (
        <>
          <Button title="Post to Instagram" variant="signal" loading={a.busy === "instagram"} disabled={status("instagram") === "PUBLISHED"} onPress={() => publish("instagram")} />
          <Row gap={8}>
            <Button style={{ flex: 1 }} small variant="secondary" title="Post story" loading={a.busy === "instagram_story"} disabled={status("instagram_story") === "PUBLISHED"} onPress={() => publish("instagram_story")} />
            <Button style={{ flex: 1 }} small variant="secondary" title="WhatsApp Status" loading={a.busy === "whatsapp_status"} disabled={["PUBLISHED", "QUEUED", "CLAIMED"].includes(status("whatsapp_status") ?? "")} onPress={() => publish("whatsapp_status")} />
          </Row>
        </>
      )}
      <Button small variant="ghost" title="Run today's automation" loading={a.busy === "daily"} onPress={() => a.run("daily", () => api("/api/v1/growth/run-daily", { method: "POST" }), (r) => (r.skipped ? "Today's campaign already ran — it never posts twice a day." : `Today's campaign: Instagram ${nice(r.instagram?.status)}, story ${nice(r.instagramStory?.status)}, WhatsApp ${nice(r.whatsapp?.status)}.`))} />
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
          {["FAILED", "NOT_CONFIGURED", "EXPIRED"].includes(p.status) && (
            <Button small variant="ghost" title="Retry" loading={a.busy === `retry-${p.id}`} onPress={() => a.run(`retry-${p.id}`, () => api(`/api/v1/growth/posts/${p.id}/retry`, { method: "POST" }), (r) => `Retry: ${nice(r.status)}${r.error ? ` — ${r.error}` : ""}`)} />
          )}
        </View>
      ))}
    </Card>
  );
}

export function Studio() {
  const now = useNow();
  const a = useActions();
  const igRef = useMemo(() => doc(db, "integrationStatus", "instagram"), []);
  const waRef = useMemo(() => doc(db, "integrationStatus", "whatsapp"), []);
  const ig = useLiveDoc<any>(igRef, []);
  const wa = useLiveDoc<any>(waRef, []);
  const cq = useMemo(() => query(collection(db, "campaigns"), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(1)), []);
  const pq = useMemo(() => query(collection(db, "socialPosts"), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(15)), []);
  const campaigns = useLive<any>(cq, []);
  const posts = useLive<any>(pq, []);
  const loading = ig.loading || wa.loading || campaigns.loading;
  return (
    <Screen ambient="intro" bottomInset={90}>
      <View style={{ marginBottom: 18, gap: 4 }}>
        <Row gap={10}><Sparkles size={24} color={palette.lavender} /><Text variant="title">Studio</Text></Row>
        <Text variant="body" tone="muted">Instagram and WhatsApp on autopilot — or post right now.</Text>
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
          <TodayCard c={campaigns.data[0] ?? null} posts={posts.data} a={a} />
          <InstagramCard st={ig.data} a={a} />
          <WhatsAppCard st={wa.data} a={a} now={now} />
          <History posts={posts.data} a={a} />
        </View>
      )}
    </Screen>
  );
}
