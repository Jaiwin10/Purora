import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { CalendarClock, Plus, ShieldCheck, Wrench } from "lucide-react-native";
import { maintenanceSchedule, SERVICE_TYPE_LABEL, warrantyStatus, type ServiceType } from "@purora/domain";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { useLive } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { Screen } from "@/ui/screen";
import { Badge, Button, Card, Empty, Row, Skeleton, Tap, Text } from "@/ui/primitives";
import { ProductImage } from "@/ui/product-image";

const svcTone = (s: string) => (({ COMPLETED: "good", CANCELLED: "bad", IN_PROGRESS: "warn", ASSIGNED: "info" } as Record<string, any>)[s] ?? "neutral");

export default function Care() {
  const { theme } = useTheme();
  const profile = useProfile();
  const uid = profile?.uid;
  const regs = useLive<any>(useMemo(() => (uid ? query(collection(db, "registrations"), where("userId", "==", uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(20)) : null), [uid]), [uid]);
  const svc = useLive<any>(useMemo(() => (uid ? query(collection(db, "serviceRequests"), where("userId", "==", uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(20)) : null), [uid]), [uid]);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <Screen ambient="care" bottomInset={90}>
      <Text variant="label" tone="accent">PURORA Care</Text>
      <Text variant="title" style={{ marginTop: 6 }}>Care Passport</Text>
      <Text tone="muted" style={{ marginTop: 6 }}>Warranty, maintenance and service history for every appliance you register.</Text>
      <Row style={{ marginTop: 18 }}>
        <Button small title="Register appliance" icon={<Plus size={16} color={theme.bg} />} onPress={() => router.push("/register-appliance")} />
        <Button small variant="ghost" title="Book a service" icon={<Wrench size={15} color={theme.text} />} onPress={() => router.push("/book-service")} />
      </Row>

      <View style={{ gap: 14, marginTop: 22 }}>
        {regs.loading ? <Skeleton h={160} r={22} /> : regs.data.length === 0 ? (
          <Card><Empty title="No appliances yet" body="Register your purifier to get warranty tracking and maintenance reminders based on its service plan." /></Card>
        ) : regs.data.map((r, i) => {
          const w = warrantyStatus(r.purchasedOn, r.warrantyMonths ?? 0, today);
          const sched = maintenanceSchedule(r.installedOn, r.maintenance ?? [], r.lastServiced ?? {}, today);
          return (
            <Animated.View key={r.id} entering={FadeInDown.delay(i * 80).duration(500)}>
              <Card style={{ gap: 14 }}>
                <Row gap={14}>
                  <ProductImage p={{ image: r.productImage, name: r.productName }} style={{ width: 64, height: 64 }} rounded={14} />
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyBold">{r.productName}</Text>
                    <Text variant="caption" tone="muted">Serial {r.serialNumber ?? "not recorded"} · installed {r.installedOn}</Text>
                    <Text variant="caption" tone="dim">{r.serviceCount} service{r.serviceCount === 1 ? "" : "s"} recorded</Text>
                  </View>
                </Row>
                <Row gap={8}><ShieldCheck size={16} color={w.active ? theme.good : theme.bad} /><Text variant="caption">{w.active ? `Warranty active until ${w.expiresOn}${w.expiringSoon ? " — ending soon" : ""}` : `Warranty ended ${w.expiresOn}`}</Text></Row>
                <View style={{ gap: 8 }}>
                  {sched.map((s) => (
                    <Row key={s.label} style={{ justifyContent: "space-between" }}>
                      <Row gap={8}><CalendarClock size={15} color={theme.textMuted} /><Text variant="caption">{s.label}</Text></Row>
                      <Badge label={`${s.status === "OVERDUE" ? "Overdue · " : s.status === "DUE_SOON" ? "Due · " : ""}${s.dueDate}`} tone={s.status === "OVERDUE" ? "bad" : s.status === "DUE_SOON" ? "warn" : "neutral"} />
                    </Row>
                  ))}
                  {!sched.length && <Text variant="caption" tone="dim">This product has no scheduled maintenance.</Text>}
                </View>
                <Button small variant="secondary" title="Book service for this appliance" onPress={() => router.push({ pathname: "/book-service", params: { registrationId: r.id } })} />
              </Card>
            </Animated.View>
          );
        })}
      </View>

      <Text variant="heading" style={{ marginTop: 30, marginBottom: 12 }}>Service requests</Text>
      <View style={{ gap: 10 }}>
        {svc.loading ? <Skeleton h={80} r={18} /> : svc.data.length === 0 ? <Text tone="muted">No service requests yet.</Text> : svc.data.map((s) => (
          <Tap key={s.id} onPress={() => router.push({ pathname: "/service/[id]", params: { id: s.id } })} accessibilityRole="button">
            <Card style={{ gap: 6 }}>
              <Row style={{ justifyContent: "space-between" }}><Text variant="bodyBold">{SERVICE_TYPE_LABEL[s.type as ServiceType]}</Text><Badge label={s.status.replaceAll("_", " ").toLowerCase()} tone={svcTone(s.status)} /></Row>
              <Text variant="caption" tone="muted">{s.ticket} · {s.productName}</Text>
              <Text variant="caption" tone="dim">{s.date} · {s.window}{s.technicianName ? ` · ${s.technicianName}` : ""}</Text>
            </Card>
          </Tap>
        ))}
      </View>
    </Screen>
  );
}
