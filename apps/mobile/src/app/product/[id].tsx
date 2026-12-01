import { useEffect, useState } from "react";
import { FlatList, ScrollView, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeInUp, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, interpolate, Extrapolation } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { arrayRemove, arrayUnion, doc, updateDoc } from "firebase/firestore";
import { ArrowLeft, Heart, Minus, Plus, ShieldCheck, Wrench, ZoomIn } from "lucide-react-native";
import { compatibleProducts, formatINR, wholesaleUnitPrice } from "@purora/domain";
import { db } from "@/lib/firebase";
import { productImageUri } from "@/lib/config";
import { pushRecentlyViewed } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { useCart } from "@/providers/cart";
import { useCatalog } from "@/providers/catalog";
import { useTheme } from "@/providers/theme";
import { Badge, Button, Card, Empty, Row, Tap, Text } from "@/ui/primitives";
import { ProductImage } from "@/ui/product-image";
import { ProductCard, usePriceFor } from "@/ui/product-card";
import { Lightbox } from "@/ui/lightbox";

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { byId, products, loading } = useCatalog();
  const profile = useProfile();
  const cart = useCart();
  const priceFor = usePriceFor();
  const p = byId.get(id);
  const isDealer = profile?.role === "dealer";
  const [qty, setQty] = useState(1);
  const [lightbox, setLightbox] = useState(false);
  const [added, setAdded] = useState(false);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const heroStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(scrollY.value, [-200, 0, 400], [-60, 0, 120], Extrapolation.CLAMP) }, { scale: interpolate(scrollY.value, [-200, 0], [1.25, 1], Extrapolation.CLAMP) }],
  }));

  useEffect(() => { if (p) { pushRecentlyViewed(p.id); setQty(isDealer ? p.dealerMinQty : 1); } }, [p?.id, isDealer]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return <View style={{ flex: 1, backgroundColor: theme.bg, justifyContent: "center" }}>{loading ? null : <Empty title="Product not found" body="It may no longer be available." action={<Button title="Back to shop" onPress={() => router.replace("/(tabs)/shop")} />} />}</View>;

  const price = priceFor(p, qty);
  const unit = isDealer ? wholesaleUnitPrice(p, profile?.dealer?.tier ?? "STANDARD", qty) : price.unit;
  const fav = profile?.favourites?.includes(p.id);
  const compat = compatibleProducts(p, products).slice(0, 10);
  const canOrder = !isDealer || profile?.dealer?.status === "APPROVED";
  const max = Math.min(p.stock, isDealer ? 500 : 10);
  const img = productImageUri(p);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false}>
        <Animated.View style={heroStyle}>
          <Tap onPress={() => img && setLightbox(true)} accessibilityRole="imagebutton" accessibilityLabel="Open full-screen image" haptic={false}>
            <ProductImage p={p} style={{ width, height: width * 1.05 }} rounded={0} />
            <View style={{ position: "absolute", right: 18, bottom: 34, backgroundColor: "rgba(16,23,25,0.6)", borderRadius: 99, padding: 10 }}><ZoomIn size={18} color="#F4F2EA" /></View>
          </Tap>
        </Animated.View>
        <View style={{ marginTop: -24, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: theme.bg, padding: 20, gap: 18 }}>
          <Animated.View entering={FadeInDown.duration(500)} style={{ gap: 8 }}>
            <Row style={{ justifyContent: "space-between" }}>
              <Text variant="label" tone="accent">{p.brand}</Text>
              <Text variant="caption" tone="dim">{p.sku}</Text>
            </Row>
            <Text variant="title">{p.name}</Text>
            <Text tone="muted">{p.tagline}</Text>
            <Row style={{ alignItems: "baseline", marginTop: 4 }} gap={10}>
              <Text variant="price" style={{ fontSize: 26 }}>{formatINR(unit)}</Text>
              {price.list > unit && <Text tone="dim" style={{ textDecorationLine: "line-through" }}>{formatINR(price.list)}</Text>}
              {!isDealer && p.discountPercent > 0 && <Badge label={`${p.discountPercent}% off`} tone="signal" />}
            </Row>
            {isDealer && <Text variant="caption" tone="muted">Wholesale · {profile?.dealer?.tier} tier · minimum {p.dealerMinQty} units · extra 3% at 20+, 5% at 50+</Text>}
            <Text variant="caption" tone={p.stock <= 0 ? "bad" : p.stock <= p.lowStockThreshold ? "warn" : "good"}>{p.stock <= 0 ? "Out of stock" : p.stock <= p.lowStockThreshold ? `Only ${p.stock} left` : `${p.stock} in stock`}</Text>
          </Animated.View>

          <Text>{p.description}</Text>
          {p.features.length > 0 && <View style={{ gap: 6 }}>{p.features.map((f) => <Row key={f} gap={10}><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: theme.accent }} /><Text>{f}</Text></Row>)}</View>}

          <Card style={{ gap: 12 }}>
            <Text variant="label" tone="dim">Specifications</Text>
            {Object.entries(p.specs).map(([k, v]) => (
              <Row key={k} style={{ justifyContent: "space-between", alignItems: "flex-start" }}><Text tone="muted" style={{ flex: 1 }}>{k}</Text><Text variant="bodyBold" style={{ flex: 1.3, textAlign: "right" }}>{v}</Text></Row>
            ))}
          </Card>

          <Row style={{ alignItems: "stretch" }} gap={12}>
            <Card style={{ flex: 1, gap: 6 }}><ShieldCheck size={20} color={theme.accent} /><Text variant="bodyBold">{p.warrantyMonths ? `${p.warrantyMonths >= 12 ? `${p.warrantyMonths / 12} year` : `${p.warrantyMonths} month`} warranty` : "No warranty"}</Text><Text variant="caption" tone="muted">Register in Care after delivery.</Text></Card>
            <Card style={{ flex: 1, gap: 6 }}><Wrench size={20} color={theme.accent} /><Text variant="bodyBold">Maintenance</Text><Text variant="caption" tone="muted">{p.maintenance.length ? p.maintenance.map((m) => `${m.label}: every ${m.intervalMonths} mo`).join("\n") : "No scheduled maintenance."}</Text></Card>
          </Row>

          {compat.length > 0 && (
            <View style={{ gap: 12 }}>
              <Text variant="heading">{p.platform ? "Compatible filters & spares" : "Fits these purifiers"}</Text>
              <FlatList horizontal data={compat} keyExtractor={(x) => x.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }} renderItem={({ item, index }) => <ProductCard p={item} width={150} index={index} />} />
            </View>
          )}
        </View>
      </Animated.ScrollView>

      <View style={{ position: "absolute", top: insets.top + 8, left: 16, right: 16, flexDirection: "row", justifyContent: "space-between" }}>
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)/shop"))} accessibilityLabel="Back" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(244,242,234,0.92)", alignItems: "center", justifyContent: "center" }}><ArrowLeft size={20} color="#101719" /></Tap>
        {profile && (
          <Tap accessibilityLabel={fav ? "Remove from favourites" : "Add to favourites"} onPress={() => updateDoc(doc(db, "users", profile.uid), { favourites: fav ? arrayRemove(p.id) : arrayUnion(p.id) }).catch(() => undefined)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(244,242,234,0.92)", alignItems: "center", justifyContent: "center" }}>
            <Heart size={20} color={fav ? "#C2412D" : "#101719"} fill={fav ? "#C2412D" : "transparent"} />
          </Tap>
        )}
      </View>

      <Animated.View entering={FadeInUp.delay(250).duration(500)} style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, paddingBottom: insets.bottom + 14, backgroundColor: theme.bg, borderTopWidth: 1, borderColor: theme.line, flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Row gap={4} style={{ borderRadius: 26, borderWidth: 1, borderColor: theme.line, height: 52, paddingHorizontal: 6 }}>
          <Tap accessibilityLabel="Decrease quantity" onPress={() => setQty((q) => Math.max(isDealer ? p.dealerMinQty : 1, q - (isDealer ? 5 : 1)))} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}><Minus size={18} color={theme.text} /></Tap>
          <Text variant="bodyBold" style={{ minWidth: 30, textAlign: "center" }} accessibilityLabel={`Quantity ${qty}`}>{qty}</Text>
          <Tap accessibilityLabel="Increase quantity" onPress={() => setQty((q) => Math.min(max, q + (isDealer ? 5 : 1)))} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}><Plus size={18} color={theme.text} /></Tap>
        </Row>
        <Button style={{ flex: 1 }} variant={added ? "signal" : "primary"} disabled={p.stock <= 0 || !canOrder} title={!canOrder ? "Awaiting dealer approval" : p.stock <= 0 ? "Out of stock" : added ? "Added — view cart" : `Add · ${formatINR(unit * qty)}`}
          onPress={() => {
            if (added) return router.push("/(tabs)/cart");
            cart.add(p.id, qty);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
            setAdded(true);
          }} />
      </Animated.View>

      {img && <Lightbox images={[img]} visible={lightbox} onClose={() => setLightbox(false)} title={p.name} />}
    </View>
  );
}
