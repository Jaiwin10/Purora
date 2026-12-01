import { useEffect, useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import { Crosshair, Search } from "lucide-react-native";
import { AddressSchema } from "@purora/domain";
import { api } from "@/lib/api";
import { useProfile } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Button, ErrorBox, Input, Row, Tap, Text } from "@/ui/primitives";
import { MapPicker, type MapPickerHandle } from "@/ui/map-picker";

interface Geo { label: string; lat: number; lng: number; line1: string; line2: string; city: string; state: string; pincode: string }

export default function AddressScreen() {
  const { theme } = useTheme();
  const profile = useProfile();
  const { returnTo } = useLocalSearchParams<{ returnTo?: string }>();
  const map = useRef<MapPickerHandle>(null);
  const [center, setCenter] = useState({ lat: 9.9312, lng: 76.2673 }); // Kochi
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<Geo[]>([]);
  const [f, setF] = useState({ label: "Home", name: profile?.fullName ?? "", phone: profile?.phone ?? "", line1: "", line2: "", city: "", state: "", pincode: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  const fill = (g: Geo) => setF((s) => ({ ...s, line1: g.line1 || s.line1, line2: g.line2 || s.line2, city: g.city || s.city, state: g.state || s.state, pincode: g.pincode || s.pincode }));

  async function locate() {
    setBusy("locate");
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") return setMsg("Location permission is off. Search or move the map instead.");
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      map.current?.moveTo(pos.coords.latitude, pos.coords.longitude);
    } catch {
      setMsg("Couldn't get your location. Search or move the map instead.");
    } finally { setBusy(null); }
  }
  useEffect(() => { locate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function reverse() {
    setBusy("reverse");
    try {
      const r = await api<Geo[]>(`/api/v1/geocode?lat=${center.lat}&lng=${center.lng}`);
      if (r[0]) fill(r[0]); else setMsg("No address found here. Fill it in below.");
    } catch (e: any) { setMsg(e.message); } finally { setBusy(null); }
  }

  async function doSearch() {
    if (search.trim().length < 3) return;
    setBusy("search");
    try { setResults(await api<Geo[]>(`/api/v1/geocode?q=${encodeURIComponent(search.trim())}`)); }
    catch (e: any) { setMsg(e.message); } finally { setBusy(null); }
  }

  async function save() {
    const parsed = AddressSchema.safeParse({ ...f, phone: f.phone.replace(/\s/g, ""), lat: center.lat, lng: center.lng });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    setBusy("save");
    try {
      const addresses = [parsed.data, ...(profile?.addresses ?? [])].slice(0, 5);
      await api("/api/v1/me", { method: "PATCH", body: { addresses } });
      if (returnTo) router.back(); else router.back();
    } catch (e: any) { setMsg(e.message); } finally { setBusy(null); }
  }

  return (
    <Screen>
      <Header title="Add an address" subtitle="Move the map so the pin sits on your door" />
      <Row style={{ height: 50, borderRadius: 25, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 16, marginBottom: 10 }}>
        <Search size={18} color={theme.textMuted} />
        <TextInput value={search} onChangeText={setSearch} placeholder="Search area, street or landmark" placeholderTextColor={theme.textDim} onSubmitEditing={doSearch} returnKeyType="search" accessibilityLabel="Search address" style={{ flex: 1, color: theme.text, fontFamily: "Manrope_500Medium", fontSize: 15 }} />
      </Row>
      {results.length > 0 && (
        <View style={{ gap: 6, marginBottom: 10 }}>
          {results.map((r) => (
            <Tap key={`${r.lat}${r.lng}`} onPress={() => { setResults([]); setCenter({ lat: r.lat, lng: r.lng }); map.current?.moveTo(r.lat, r.lng); fill(r); }} style={{ padding: 12, borderRadius: 14, backgroundColor: theme.surface }}>
              <Text variant="caption" numberOfLines={2}>{r.label}</Text>
            </Tap>
          ))}
        </View>
      )}
      <MapPicker ref={map} lat={center.lat} lng={center.lng} onMove={(lat, lng) => setCenter({ lat, lng })} />
      <Row style={{ marginTop: 12 }}>
        <Button small variant="secondary" title="Use my location" icon={<Crosshair size={15} color={theme.text} />} loading={busy === "locate"} onPress={locate} />
        <Button small title="Fill from pin" loading={busy === "reverse"} onPress={reverse} />
      </Row>
      {msg && <View style={{ marginTop: 12 }}><ErrorBox message={msg} /></View>}
      <View style={{ gap: 14, marginTop: 20 }}>
        <Input label="Label" value={f.label} onChangeText={set("label")} placeholder="Home, Office…" />
        <Input label="Recipient name" value={f.name} onChangeText={set("name")} error={errors.name} />
        <Input label="Phone" value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" error={errors.phone} />
        <Input label="House, building, street" value={f.line1} onChangeText={set("line1")} error={errors.line1} />
        <Input label="Area / landmark (optional)" value={f.line2} onChangeText={set("line2")} />
        <Row gap={12}><View style={{ flex: 1 }}><Input label="City" value={f.city} onChangeText={set("city")} error={errors.city} /></View><View style={{ flex: 1 }}><Input label="PIN code" value={f.pincode} onChangeText={set("pincode")} keyboardType="number-pad" maxLength={6} error={errors.pincode} /></View></Row>
        <Input label="State" value={f.state} onChangeText={set("state")} error={errors.state} />
        <Text variant="caption" tone="dim">Map data © OpenStreetMap contributors.</Text>
        <Button title="Save address" onPress={save} loading={busy === "save"} />
      </View>
    </Screen>
  );
}
