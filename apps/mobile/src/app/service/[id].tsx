import { useState } from "react";
import { Linking, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";
import { doc } from "firebase/firestore";
import { MapPin, Phone, Plus, Minus } from "lucide-react-native";
import { SERVICE_TYPE_LABEL, type ServiceType } from "@purora/domain";
import { db } from "@/lib/firebase";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useLiveDoc } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { useCatalog } from "@/providers/catalog";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Badge, Button, Card, ErrorBox, Input, Row, Skeleton, Tap, Text } from "@/ui/primitives";

const STEPS = ["REQUESTED", "ASSIGNED", "IN_PROGRESS", "COMPLETED"] as const;
const LABEL: Record<string, string> = { REQUESTED: "Requested", ASSIGNED: "Technician assigned", IN_PROGRESS: "In progress", COMPLETED: "Completed", CANCELLED: "Cancelled" };

export default function ServiceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const profile = useProfile();
  const { products } = useCatalog();
  const { data: s, loading, error } = useLiveDoc<any>(doc(db, "serviceRequests", id), [id]);
  const [note, setNote] = useState("");
  const [parts, setParts] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  if (loading) return <Screen ambient="care"><Header title="Service" /><Skeleton h={200} r={22} /></Screen>;
  if (error || !s) return <Screen ambient="care"><Header title="Service" /><ErrorBox message={error ?? "Not found."} /></Screen>;

  const isTech = profile?.role === "technician";
  const step = STEPS.indexOf(s.status);
  const spareOptions = products.filter((p) => ["kit", "sediment", "carbon", "membrane", "spare"].includes(p.category) && (p.fits.length === 0 || !s.productId || products.find((x) => x.id === s.productId)?.platform == null || p.fits.includes(products.find((x) => x.id === s.productId)!.platform!)));

  async function update(status: string) {
    setBusy(status); setActionError(null);
    try {
      const partsUsed = Object.entries(parts).filter(([, q]) => q > 0).map(([productId, quantity]) => ({ productId, quantity }));
      await api(`/api/v1/service/${id}`, { method: "PATCH", body: { status, note: note || undefined, partsUsed: status === "COMPLETED" && partsUsed.length ? partsUsed : undefined } });
      setNote("");
    } catch (e: any) { setActionError(e.message); } finally { setBusy(null); }
  }

  return (
    <Screen ambient="care">
      <Header title={SERVICE_TYPE_LABEL[s.type as ServiceType]} subtitle={`${s.ticket} · ${s.productName}`} right={<Badge label={LABEL[s.status] ?? s.status} tone={s.status === "COMPLETED" ? "good" : s.status === "CANCELLED" ? "bad" : "info"} />} />
      {s.status !== "CANCELLED" && (
        <Card style={{ marginBottom: 16, gap: 10 }}>
          {STEPS.map((st, i) => (
            <Row key={st} gap={12}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i <= step ? theme.accent : theme.line }} />
              <Text variant={i === step ? "bodyBold" : "body"} tone={i <= step ? "text" : "dim"}>{LABEL[st]}</Text>
              <Text variant="caption" tone="dim" style={{ marginLeft: "auto" }}>{dateTime(s.history?.find((h: any) => h.status === st)?.at)}</Text>
            </Row>
          ))}
        </Card>
      )}
      <Card style={{ gap: 8 }}>
        <Text variant="label" tone="dim">Visit</Text>
        <Text variant="bodyBold">{new Date(s.date).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })} · {s.window}</Text>
        {s.technicianName && <Text>Technician: {s.technicianName}</Text>}
        {s.technicianPhone && !isTech && <Tap onPress={() => Linking.openURL(`tel:${s.technicianPhone}`)}><Row gap={6}><Phone size={15} color={theme.accent} /><Text tone="accent">Call {s.technicianPhone}</Text></Row></Tap>}
        <Text variant="label" tone="dim" style={{ marginTop: 8 }}>Problem</Text>
        <Text>{s.description}</Text>
        {s.photoUrl && <Image source={{ uri: s.photoUrl }} style={{ width: "100%", height: 200, borderRadius: 14 }} contentFit="cover" />}
      </Card>
      {isTech && (
        <Card style={{ gap: 8, marginTop: 14 }}>
          <Text variant="label" tone="dim">Customer</Text>
          <Text variant="bodyBold">{s.customer?.name}</Text>
          <Tap onPress={() => Linking.openURL(`tel:${s.customer?.phone}`)}><Row gap={6}><Phone size={15} color={theme.accent} /><Text tone="accent">{s.customer?.phone}</Text></Row></Tap>
          <Tap onPress={() => s.address.lat != null && Linking.openURL(`https://www.openstreetmap.org/?mlat=${s.address.lat}&mlon=${s.address.lng}#map=17/${s.address.lat}/${s.address.lng}`)}>
            <Row gap={6} style={{ alignItems: "flex-start" }}><MapPin size={15} color={theme.accent} /><Text style={{ flex: 1 }}>{s.address.line1}{s.address.line2 ? `, ${s.address.line2}` : ""}, {s.address.city} {s.address.pincode}</Text></Row>
          </Tap>
        </Card>
      )}
      {s.notes?.length > 0 && <Card style={{ marginTop: 14, gap: 6 }}><Text variant="label" tone="dim">Notes</Text>{s.notes.map((n: any, i: number) => <Text key={i} variant="caption">• {n.text}</Text>)}</Card>}
      {s.partsUsed?.length > 0 && <Card style={{ marginTop: 14, gap: 6 }}><Text variant="label" tone="dim">Parts used</Text>{s.partsUsed.map((p: any) => <Text key={p.productId} variant="caption">{p.quantity} × {p.name}</Text>)}</Card>}

      {actionError && <View style={{ marginTop: 14 }}><ErrorBox message={actionError} /></View>}
      {isTech && (s.status === "ASSIGNED" || s.status === "IN_PROGRESS") && (
        <View style={{ gap: 14, marginTop: 18 }}>
          <Input label="Inspection notes" value={note} onChangeText={setNote} multiline placeholder="What you found and did" style={{ minHeight: 80, textAlignVertical: "top", paddingTop: 12 }} />
          {s.status === "IN_PROGRESS" && (
            <Card style={{ gap: 10 }}>
              <Text variant="label" tone="dim">Replacement parts used</Text>
              {spareOptions.slice(0, 8).map((p) => (
                <Row key={p.id} style={{ justifyContent: "space-between" }}>
                  <Text variant="caption" style={{ flex: 1 }} numberOfLines={1}>{p.name}</Text>
                  <Row gap={4}>
                    <Tap onPress={() => setParts((x) => ({ ...x, [p.id]: Math.max(0, (x[p.id] ?? 0) - 1) }))} style={{ padding: 6 }} accessibilityLabel={`Fewer ${p.name}`}><Minus size={14} color={theme.text} /></Tap>
                    <Text variant="bodyBold" style={{ minWidth: 18, textAlign: "center" }}>{parts[p.id] ?? 0}</Text>
                    <Tap onPress={() => setParts((x) => ({ ...x, [p.id]: Math.min(20, (x[p.id] ?? 0) + 1) }))} style={{ padding: 6 }} accessibilityLabel={`More ${p.name}`}><Plus size={14} color={theme.text} /></Tap>
                  </Row>
                </Row>
              ))}
            </Card>
          )}
          {s.status === "ASSIGNED" ? <Button title="Start job" loading={busy === "IN_PROGRESS"} onPress={() => update("IN_PROGRESS")} /> : <Button variant="signal" title="Complete job" loading={busy === "COMPLETED"} onPress={() => update("COMPLETED")} />}
        </View>
      )}
      {!isTech && s.status === "REQUESTED" && <Button style={{ marginTop: 18 }} variant="danger" title="Cancel request" loading={busy === "CANCELLED"} onPress={() => update("CANCELLED")} />}
    </Screen>
  );
}
