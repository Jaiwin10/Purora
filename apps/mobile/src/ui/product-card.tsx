import { View } from "react-native";
import { router } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { formatINR, retailUnitPrice, wholesaleUnitPrice, type Product } from "@purora/domain";
import { useProfile } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { ProductImage } from "./product-image";
import { Text, Tap } from "./primitives";
import { palette, radius } from "./tokens";

/** Price as the current viewer will pay it: retail (with discount) or this dealer's wholesale tier price. */
export function usePriceFor() {
  const profile = useProfile();
  const isDealer = profile?.role === "dealer";
  return (p: Product, qty = 1) => {
    if (isDealer) {
      const q = Math.max(qty, p.dealerMinQty);
      return { unit: wholesaleUnitPrice(p, profile?.dealer?.tier ?? "STANDARD", q), list: p.dealerPrice, wholesale: true, minQty: p.dealerMinQty };
    }
    return { unit: retailUnitPrice(p), list: p.retailPrice, wholesale: false, minQty: 1 };
  };
}

export function ProductCard({ p, width, index = 0 }: { p: Product; width: number; index?: number }) {
  const { theme } = useTheme();
  const priceFor = usePriceFor();
  const price = priceFor(p);
  const out = p.stock <= 0;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 45).springify().damping(18)} style={{ width }}>
      <Tap onPress={() => router.push({ pathname: "/product/[id]", params: { id: p.id } })} accessibilityRole="button" accessibilityLabel={`${p.name}, ${formatINR(price.unit)}`}>
        <ProductImage p={p} style={{ width, height: width * 1.08 }} rounded={radius.lg} />
        {p.discountPercent > 0 && !price.wholesale && (
          <View style={{ position: "absolute", top: 10, left: 10, backgroundColor: palette.apricot, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 3 }}>
            <Text variant="caption" style={{ color: palette.ink, fontFamily: "Manrope_700Bold", fontSize: 11 }}>{p.discountPercent}% off</Text>
          </View>
        )}
        <View style={{ paddingTop: 10, gap: 2 }}>
          <Text variant="caption" tone="dim" numberOfLines={1}>{p.brand}</Text>
          <Text variant="bodyBold" numberOfLines={2} style={{ minHeight: 44 }}>{p.name}</Text>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
            <Text variant="price" style={{ fontSize: 17 }}>{formatINR(price.unit)}</Text>
            {price.list > price.unit && <Text variant="caption" tone="dim" style={{ textDecorationLine: "line-through" }}>{formatINR(price.list)}</Text>}
          </View>
          <Text variant="caption" tone={out ? "bad" : p.stock <= p.lowStockThreshold ? "warn" : "muted"}>
            {out ? "Out of stock" : price.wholesale ? `Wholesale · min ${price.minQty}` : p.stock <= p.lowStockThreshold ? `Only ${p.stock} left` : "In stock"}
          </Text>
        </View>
      </Tap>
    </Animated.View>
  );
}
