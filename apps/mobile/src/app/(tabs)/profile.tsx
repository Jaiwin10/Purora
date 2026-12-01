import { useEffect, useState } from "react";
import { Alert, View } from "react-native";
import { router } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Bell, ChevronRight, Gift, LogOut, MapPin, Moon, Package, Play, Smartphone, Sun, SunMoon } from "lucide-react-native";
import { formatINR } from "@purora/domain";
import { registerForPush } from "@/lib/push";
import { useAuth } from "@/providers/auth";
import { useTheme, type ThemePref } from "@/providers/theme";
import { Screen } from "@/ui/screen";
import { Badge, Card, Row, Tap, Text } from "@/ui/primitives";
import { INTRO_KEY } from "../index";

function Item({ icon, title, sub, onPress, right }: { icon: React.ReactNode; title: string; sub?: string; onPress?: () => void; right?: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <Tap onPress={onPress} disabled={!onPress} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: theme.accentSoft, alignItems: "center", justifyContent: "center" }}>{icon}</View>
      <View style={{ flex: 1 }}><Text variant="bodyBold">{title}</Text>{sub && <Text variant="caption" tone="muted">{sub}</Text>}</View>
      {right ?? (onPress && <ChevronRight size={18} color={theme.textDim} />)}
    </Tap>
  );
}

export default function Profile() {
  const auth = useAuth();
  const { theme, pref, setPref } = useTheme();
  const [push, setPush] = useState<string | null>(null);
  useEffect(() => {
    if (auth.status === "ready") registerForPush().then((r) => setPush(r.ok ? "On" : r.reason ?? "Off"));
  }, [auth.status]);
  if (auth.status !== "ready") return null;
  const p = auth.profile;
  const roleLabel = p.role === "dealer" ? `${p.dealer?.tier} dealer · ${p.dealer?.status === "APPROVED" ? "approved" : p.dealer?.status?.toLowerCase().replace("_", " ")}` : p.role === "technician" ? "Technician" : p.role === "admin" ? "Admin" : "Customer";
  const ThemeBtn = ({ v, Icon, label }: { v: ThemePref; Icon: typeof Sun; label: string }) => (
    <Tap onPress={() => setPref(v)} accessibilityRole="radio" accessibilityState={{ checked: pref === v }} style={{ flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: pref === v ? theme.text : "transparent" }}>
      <Icon size={16} color={pref === v ? theme.bg : theme.textMuted} /><Text variant="caption" style={{ color: pref === v ? theme.bg : theme.textMuted, fontFamily: "Manrope_700Bold" }}>{label}</Text>
    </Tap>
  );
  return (
    <Screen bottomInset={90}>
      <Text variant="title">{p.fullName}</Text>
      <Text tone="muted">{p.email}</Text>
      <View style={{ marginTop: 10 }}><Badge label={roleLabel} tone={p.role === "dealer" && p.dealer?.status !== "APPROVED" ? "warn" : "info"} /></View>

      {p.role === "customer" && (
        <Tap onPress={() => router.push("/referral")} style={{ marginTop: 22 }}>
          <Card style={{ backgroundColor: theme.text, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Gift size={26} color={theme.signal} />
            <View style={{ flex: 1 }}><Text variant="bodyBold" style={{ color: theme.bg }}>Invite friends</Text><Text variant="caption" style={{ color: theme.bg, opacity: 0.7 }}>Your code {p.referralCode} · {formatINR(p.referralCredit ?? 0)} credit</Text></View>
            <ChevronRight size={18} color={theme.bg} />
          </Card>
        </Tap>
      )}

      <Card style={{ marginTop: 18, paddingVertical: 4 }}>
        {p.role !== "technician" && <Item icon={<Package size={18} color={theme.accent} />} title="Orders" sub="Track and manage your orders" onPress={() => router.push("/orders")} />}
        <Item icon={<Bell size={18} color={theme.accent} />} title="Notifications" sub="Order, service and account updates" onPress={() => router.push("/notifications")} />
        <Item icon={<MapPin size={18} color={theme.accent} />} title="Addresses" sub={`${p.addresses?.length ?? 0} saved`} onPress={() => router.push("/address")} />
        <Item icon={<Smartphone size={18} color={theme.accent} />} title="Push notifications" sub={push ?? "Checking…"} onPress={() => registerForPush().then((r) => setPush(r.ok ? "On" : r.reason ?? "Off"))} right={<Text variant="caption" tone="accent">Retry</Text>} />
      </Card>

      <Text variant="label" tone="dim" style={{ marginTop: 22, marginBottom: 10 }}>Appearance</Text>
      <Row gap={4} style={{ borderRadius: 26, borderWidth: 1, borderColor: theme.line, padding: 4, backgroundColor: theme.surface }}>
        <ThemeBtn v="system" Icon={SunMoon} label="System" />
        <ThemeBtn v="light" Icon={Sun} label="Light" />
        <ThemeBtn v="dark" Icon={Moon} label="Dark" />
      </Row>

      <Card style={{ marginTop: 18, paddingVertical: 4 }}>
        <Item icon={<Play size={18} color={theme.accent} />} title="Replay the introduction" onPress={() => { AsyncStorage.removeItem(INTRO_KEY).catch(() => undefined); router.push("/intro"); }} />
        <Item icon={<LogOut size={18} color={theme.bad} />} title="Sign out" onPress={() => Alert.alert("Sign out?", "You'll need your password to sign back in.", [{ text: "Cancel", style: "cancel" }, { text: "Sign out", style: "destructive", onPress: () => auth.signOut().then(() => router.replace("/sign-in")) }])} />
      </Card>
      <Text variant="caption" tone="dim" style={{ textAlign: "center", marginTop: 20 }}>PURORA 1.0 · Support: support@purora.example</Text>
    </Screen>
  );
}
