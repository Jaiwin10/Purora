import { useMemo } from "react";
import { FlatList, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { ArrowRight, Bell, Clock, Droplets, Repeat, Search, ShieldAlert, Store, Wrench } from "lucide-react-native";
import { CATEGORIES, compatibleProducts, formatINR, maintenanceSchedule, ORDER_STATUS_LABEL, type OrderStatus, type Product } from "@purora/domain";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { useLive, useRecentlyViewed } from "@/lib/hooks";
import { useAuth, type Profile } from "@/providers/auth";
import { useCart } from "@/providers/cart";
import { useCatalog } from "@/providers/catalog";
import { useTheme } from "@/providers/theme";
import { Screen } from "@/ui/screen";
import { Badge, Button, Card, Row, Skeleton, Tap, Text } from "@/ui/primitives";
import { ProductCard } from "@/ui/product-card";
import { JobsList } from "./jobs";
import { Studio } from "@/ui/studio";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Rail({ title, products, action }: { title: string; products: Product[]; action?: () => void }) {
  const { width } = useWindowDimensions();
  if (!products.length) return null;
  const w = Math.min(176, width * 0.42);
  return (
    <View style={{ marginTop: 32 }}>
      <Row style={{ justifyContent: "space-between", marginBottom: 14, paddingHorizontal: 20 }}>
        <Text variant="heading">{title}</Text>
        {action && <Tap onPress={action} accessibilityRole="button"><Row gap={4}><Text variant="caption" tone="accent">See all</Text><ArrowRight size={14} color="#0E8A7E" /></Row></Tap>}
      </Row>
      <FlatList horizontal data={products} keyExtractor={(p) => p.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 14 }} renderItem={({ item, index }) => <ProductCard p={item} width={w} index={index} />} />
    </View>
  );
}

function HeaderBar({ profile }: { profile: Profile }) {
  const { theme } = useTheme();
  return (
    <Row style={{ justifyContent: "space-between", paddingHorizontal: 20 }}>
      <View style={{ flex: 1 }}>
        <Text variant="caption" tone="muted">{greeting()}</Text>
        <Text variant="title" numberOfLines={1}>{profile.role === "dealer" ? profile.dealer?.businessName ?? profile.fullName : profile.fullName.split(" ")[0]}</Text>
      </View>
      <Tap onPress={() => router.push("/notifications")} accessibilityRole="button" accessibilityLabel="Notifications" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, alignItems: "center", justifyContent: "center" }}>
        <Bell size={20} color={theme.text} />
      </Tap>
    </Row>
  );
}

function LatestOrder({ uid }: { uid: string }) {
  const { theme } = useTheme();
  const q = useMemo(() => query(collection(db, "orders"), where("userId", "==", uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(1)), [uid]);
  const { data } = useLive<any>(q, [uid]);
  const o = data[0];
  if (!o || ["DELIVERED", "CANCELLED"].includes(o.status)) return null;
  return (
    <Animated.View entering={FadeInDown.duration(500)} style={{ paddingHorizontal: 20, marginTop: 20 }}>
      <Tap onPress={() => router.push({ pathname: "/orders/[id]", params: { id: o.id } })} accessibilityRole="button">
        <Card style={{ flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: theme.text }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.signal, alignItems: "center", justifyContent: "center" }}><Clock size={20} color={theme.onSignal} /></View>
          <View style={{ flex: 1 }}>
            <Text variant="caption" style={{ color: theme.bg, opacity: 0.7 }}>Order {o.number}</Text>
            <Text variant="bodyBold" style={{ color: theme.bg }}>{ORDER_STATUS_LABEL[o.status as OrderStatus]}</Text>
          </View>
          <ArrowRight size={20} color={theme.bg} />
        </Card>
      </Tap>
    </Animated.View>
  );
}

function CareNudge({ uid }: { uid: string }) {
  const { theme } = useTheme();
  const { byId } = useCatalog();
  const q = useMemo(() => query(collection(db, "registrations"), where("userId", "==", uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(5)), [uid]);
  const { data } = useLive<any>(q, [uid]);
  const today = new Date().toISOString().slice(0, 10);
  const due = data.flatMap((r) => maintenanceSchedule(r.installedOn, r.maintenance ?? [], r.lastServiced ?? {}, today).filter((s) => s.status !== "UPCOMING").map((s) => ({ ...s, r })))[0];
  if (!due) return null;
  const product = byId.get(due.r.productId);
  const kit = product ? compatibleProducts(product, [...byId.values()]).find((p) => p.category === "kit") : undefined;
  return (
    <Animated.View entering={FadeInDown.delay(80).duration(500)} style={{ paddingHorizontal: 20, marginTop: 14 }}>
      <Card style={{ gap: 12, borderColor: due.status === "OVERDUE" ? theme.bad + "66" : theme.warn + "66" }}>
        <Row gap={10}><ShieldAlert size={20} color={due.status === "OVERDUE" ? theme.bad : theme.warn} /><Text variant="bodyBold" style={{ flex: 1 }}>{due.label} {due.status === "OVERDUE" ? "overdue" : "due soon"}</Text></Row>
        <Text tone="muted">{due.r.productName} · due {due.dueDate}. Your Care Passport tracks this from your installation date.</Text>
        <Row>
          <Button small title="Book a service" onPress={() => router.push({ pathname: "/book-service", params: { registrationId: due.r.id } })} />
          {kit && <Button small variant="ghost" title="Get the kit" onPress={() => router.push({ pathname: "/product/[id]", params: { id: kit.id } })} />}
        </Row>
      </Card>
    </Animated.View>
  );
}

function CustomerHome({ profile }: { profile: Profile }) {
  const { theme } = useTheme();
  const { products, byId, loading } = useCatalog();
  const recent = useRecentlyViewed().map((id) => byId.get(id)).filter(Boolean) as Product[];
  const featured = products.filter((p) => p.featured);
  const offers = products.filter((p) => p.discountPercent >= 10).sort((a, b) => b.discountPercent - a.discountPercent).slice(0, 10);
  const favourites = (profile.favourites ?? []).map((id) => byId.get(id)).filter(Boolean) as Product[];
  const purifierCats = CATEGORIES.filter((c) => ["ro", "uv", "uf", "multi", "dispenser", "kit", "pump", "accessory"].includes(c.id));

  return (
    <Screen padded={false} bottomInset={90}>
      <HeaderBar profile={profile} />
      <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
        <Tap onPress={() => router.push({ pathname: "/(tabs)/shop", params: { focus: "1" } })} accessibilityRole="search" style={{ height: 54, borderRadius: 27, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 18, gap: 10 }}>
          <Search size={19} color={theme.textMuted} />
          <Text tone="dim">Search purifiers, filters, spares…</Text>
        </Tap>
      </View>
      <LatestOrder uid={profile.uid} />
      <CareNudge uid={profile.uid} />

      <Animated.View entering={FadeInDown.delay(120).duration(600)} style={{ marginTop: 28, marginHorizontal: 20, borderRadius: 28, overflow: "hidden", backgroundColor: "#16131F", padding: 22, minHeight: 190, justifyContent: "flex-end" }}>
        <LinearGradient colors={["#2A1F4A", "#163A35", "#121417"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={{ position: "absolute", right: -50, top: -50, width: 230, height: 230, borderRadius: 115, backgroundColor: "rgba(255,179,138,0.22)" }} />
        <View style={{ position: "absolute", right: 40, top: 46, width: 90, height: 90, borderRadius: 45, backgroundColor: "rgba(215,243,106,0.22)" }} />
        <View style={{ position: "absolute", left: -30, bottom: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: "rgba(185,168,255,0.20)" }} />
        <Droplets size={26} color="#B9A8FF" />
        <Text variant="title" style={{ color: "#F4F2EA", marginTop: 12 }}>Not sure which{"\n"}purifier fits?</Text>
        <Text style={{ color: "rgba(244,242,234,0.7)", marginTop: 6 }}>Filter by your water source and household size.</Text>
        <Tap onPress={() => router.push({ pathname: "/(tabs)/shop", params: { category: "ro" } })} style={{ marginTop: 14, alignSelf: "flex-start", backgroundColor: "#D7F36A", borderRadius: 99, paddingHorizontal: 18, height: 40, justifyContent: "center" }}>
          <Text variant="bodyBold" style={{ color: "#101719" }}>Browse purifiers</Text>
        </Tap>
      </Animated.View>

      <View style={{ marginTop: 28 }}>
        <Text variant="heading" style={{ paddingHorizontal: 20, marginBottom: 14 }}>Categories</Text>
        <FlatList horizontal data={purifierCats} keyExtractor={(c) => c.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}
          renderItem={({ item }) => (
            <Tap onPress={() => router.push({ pathname: "/(tabs)/shop", params: { category: item.id } })} style={{ paddingHorizontal: 18, height: 44, borderRadius: 22, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, justifyContent: "center" }}>
              <Text variant="bodyBold" style={{ fontSize: 14 }}>{item.name}</Text>
            </Tap>
          )} />
      </View>

      {loading ? <View style={{ padding: 20, gap: 12 }}><Skeleton h={180} r={22} /><Skeleton h={18} w="60%" /></View> : (
        <>
          <Rail title="Featured" products={featured} />
          <Rail title="Offers" products={offers} />
          <Rail title="Your favourites" products={favourites} />
          <Rail title="Recently viewed" products={recent} />
        </>
      )}
    </Screen>
  );
}

function DealerHome({ profile }: { profile: Profile }) {
  const { theme } = useTheme();
  const { byId } = useCatalog();
  const { replace } = useCart();
  const status = profile.dealer?.status;
  const q = useMemo(() => query(collection(db, "orders"), where("userId", "==", profile.uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(20)), [profile.uid]);
  const orders = useLive<any>(q, [profile.uid]);
  const freq = new Map<string, number>();
  orders.data.forEach((o) => o.lines.forEach((l: any) => freq.set(l.productId, (freq.get(l.productId) ?? 0) + l.quantity)));
  const frequent = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => byId.get(id)).filter(Boolean).slice(0, 8) as Product[];
  const last = orders.data.find((o) => o.status !== "CANCELLED");

  return (
    <Screen padded={false} ambient="dealer" bottomInset={90}>
      <HeaderBar profile={profile} />
      <View style={{ paddingHorizontal: 20, marginTop: 20, gap: 14 }}>
        {status !== "APPROVED" ? (
          <Card style={{ gap: 10, borderColor: status === "PENDING_APPROVAL" ? theme.warn + "66" : theme.bad + "66" }}>
            <Row gap={10}><Store size={20} color={status === "PENDING_APPROVAL" ? theme.warn : theme.bad} /><Text variant="bodyBold">{status === "PENDING_APPROVAL" ? "Application under review" : status === "SUSPENDED" ? "Account suspended" : "Application not approved"}</Text></Row>
            <Text tone="muted">{status === "PENDING_APPROVAL" ? "You can browse the catalogue now. Wholesale ordering unlocks as soon as the PURORA team approves your account — this screen updates by itself." : profile.dealer?.reason ?? "Please contact PURORA support."}</Text>
          </Card>
        ) : (
          <Card style={{ backgroundColor: theme.text, gap: 6 }}>
            <Text variant="label" style={{ color: theme.signal }}>{profile.dealer?.tier} dealer</Text>
            <Text variant="heading" style={{ color: theme.bg }}>Wholesale pricing is active</Text>
            <Text variant="caption" style={{ color: theme.bg, opacity: 0.75 }}>Tier discount {profile.dealer?.tier === "GOLD" ? "4%" : profile.dealer?.tier === "SILVER" ? "2%" : "0%"} on dealer prices, plus 3% at 20+ and 5% at 50+ units per line. Prices are confirmed by the server at checkout.</Text>
          </Card>
        )}
        {status === "APPROVED" && last && (
          <Card style={{ gap: 10 }}>
            <Row style={{ justifyContent: "space-between" }}><Text variant="bodyBold">Last order {last.number}</Text><Badge label={ORDER_STATUS_LABEL[last.status as OrderStatus]} tone="info" /></Row>
            <Text tone="muted">{last.itemCount} units · {formatINR(last.total)}</Text>
            <Row>
              <Button small title="Reorder" icon={<Repeat size={15} color={theme.bg} />} onPress={() => { replace(last.lines.map((l: any) => ({ productId: l.productId, quantity: l.quantity }))); router.push("/(tabs)/cart"); }} />
              <Button small variant="ghost" title="All orders" onPress={() => router.push("/orders")} />
            </Row>
          </Card>
        )}
      </View>
      <Rail title="Frequently ordered" products={frequent} />
      <Rail title="Fast-moving consumables" products={[...byId.values()].filter((p) => ["kit", "sediment", "carbon", "membrane"].includes(p.category)).slice(0, 10)} action={() => router.push({ pathname: "/(tabs)/shop", params: { category: "kit" } })} />
      <Rail title="Purifiers" products={[...byId.values()].filter((p) => ["ro", "multi"].includes(p.category)).slice(0, 10)} action={() => router.push({ pathname: "/(tabs)/shop", params: { category: "ro" } })} />
    </Screen>
  );
}

export default function HomeTab() {
  const auth = useAuth();
  if (auth.status !== "ready") return null;
  const { profile } = auth;
  if (profile.role === "admin") return <Studio />;
  if (profile.role === "dealer") return <DealerHome profile={profile} />;
  if (profile.role === "technician")
    return (
      <Screen ambient="care" bottomInset={90}>
        <Row gap={10} style={{ marginBottom: 16 }}><Wrench size={22} color="#0E8A7E" /><Text variant="title">Your jobs</Text></Row>
        <JobsList uid={profile.uid} />
      </Screen>
    );
  return <CustomerHome profile={profile} />;
}
