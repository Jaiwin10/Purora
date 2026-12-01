import { useMemo, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { collection, limit, query, where } from "firebase/firestore";
import { Camera, MapPin, X } from "lucide-react-native";
import { availableServiceDates, SERVICE_TYPE_LABEL, SERVICE_TYPES, SERVICE_WINDOWS, type ServiceType } from "@purora/domain";
import { api } from "@/lib/api";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { useLive } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Button, Card, ErrorBox, Input, Row, Tap, Text } from "@/ui/primitives";
import { Choice } from "@/ui/picker";

export default function BookService() {
  const { theme } = useTheme();
  const profile = useProfile();
  const { registrationId } = useLocalSearchParams<{ registrationId?: string }>();
  const regs = useLive<any>(useMemo(() => (profile ? query(collection(db, "registrations"), where("userId", "==", profile.uid), where("businessId", "==", config.businessId), limit(20)) : null), [profile?.uid]), [profile?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const dates = useMemo(() => availableServiceDates(new Date(), 10), []);
  const [regId, setRegId] = useState<string | null>(registrationId ?? null);
  const [type, setType] = useState<ServiceType>("REPAIR");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState<string | null>(dates[0] ?? null);
  const [win, setWin] = useState<string>(SERVICE_WINDOWS[0]);
  const [addrIdx, setAddrIdx] = useState(0);
  const [photo, setPhoto] = useState<{ uri: string; url?: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reg = regs.data.find((r) => r.id === (regId ?? regs.data[0]?.id));
  const address = profile?.addresses?.[addrIdx];

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6, base64: true, allowsEditing: true });
    if (r.canceled || !r.assets[0]?.base64) return;
    setBusy("photo"); setError(null);
    try {
      const up = await api<{ url: string }>("/api/v1/uploads", { body: { purpose: "service-photo", base64: r.assets[0].base64 } });
      setPhoto({ uri: r.assets[0].uri, url: up.url });
    } catch (e: any) {
      setError(e.message);
    } finally { setBusy(null); }
  }

  async function submit() {
    if (!reg) return setError("Register the appliance first so the technician knows what to bring.");
    if (!address) return setError("Add a service address first.");
    if (description.trim().length < 10) return setError("Describe the problem in a sentence or two.");
    setBusy("submit"); setError(null);
    try {
      const r = await api<{ id: string; ticket: string }>("/api/v1/service", { body: { productId: reg.productId, registrationId: reg.id, type, description: description.trim(), date, window: win, address, photoUrl: photo?.url } });
      router.replace({ pathname: "/service/[id]", params: { id: r.id } });
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  }

  return (
    <Screen ambient="care">
      <Header title="Book a service" subtitle="A technician visits at your chosen time" />
      <View style={{ gap: 20 }}>
        {regs.data.length > 0 ? (
          <Choice label="Appliance" options={regs.data.map((r) => ({ value: r.id, label: r.productName, sub: r.serialNumber ?? undefined }))} value={reg?.id ?? null} onChange={setRegId} />
        ) : (
          <Card style={{ gap: 10 }}><Text>Register your appliance first — it gives the technician its model and service history.</Text><Button small title="Register appliance" onPress={() => router.push("/register-appliance")} /></Card>
        )}
        <Choice label="Service type" options={SERVICE_TYPES.map((t) => ({ value: t, label: SERVICE_TYPE_LABEL[t] }))} value={type} onChange={setType} />
        <Input label="What's happening?" value={description} onChangeText={setDescription} multiline numberOfLines={4} style={{ minHeight: 100, textAlignVertical: "top", paddingTop: 14 }} placeholder="e.g. Water flow has slowed and there's a beeping sound." />
        <View style={{ gap: 8 }}>
          <Text variant="label" tone="dim">Photo (optional)</Text>
          {photo ? (
            <View><Image source={{ uri: photo.uri }} style={{ width: 120, height: 120, borderRadius: 16 }} /><Tap onPress={() => setPhoto(null)} style={{ position: "absolute", left: 96, top: 4, backgroundColor: "#0009", borderRadius: 12, padding: 4 }} accessibilityLabel="Remove photo"><X size={14} color="#fff" /></Tap></View>
          ) : <Button small variant="ghost" title="Attach a photo" icon={<Camera size={16} color={theme.text} />} loading={busy === "photo"} onPress={pickPhoto} />}
        </View>
        <Choice label="Date" options={dates.map((d) => ({ value: d, label: new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }), sub: new Date(d).toLocaleDateString("en-IN", { weekday: "short" }) }))} value={date} onChange={setDate} />
        <Choice label="Time window" options={SERVICE_WINDOWS.map((w) => ({ value: w, label: w.replace("-", " – ") }))} value={win} onChange={setWin} />
        <View style={{ gap: 8 }}>
          <Text variant="label" tone="dim">Address</Text>
          {(profile?.addresses ?? []).map((a, i) => (
            <Tap key={i} onPress={() => setAddrIdx(i)}><Card style={{ flexDirection: "row", gap: 10, borderColor: i === addrIdx ? theme.accent : theme.line }}><MapPin size={18} color={i === addrIdx ? theme.accent : theme.textMuted} /><Text style={{ flex: 1 }} variant="caption">{a.label} · {a.line1}, {a.city} {a.pincode}</Text></Card></Tap>
          ))}
          <Button small variant="ghost" title="Add an address" onPress={() => router.push("/address")} />
        </View>
        {error && <ErrorBox message={error} />}
        <Row><Button style={{ flex: 1 }} variant="signal" title="Confirm booking" loading={busy === "submit"} onPress={submit} /></Row>
      </View>
    </Screen>
  );
}
