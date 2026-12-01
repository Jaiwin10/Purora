import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import Animated, { FadeOutLeft, LinearTransition } from "react-native-reanimated";
import { Minus, Plus, Trash2 } from "lucide-react-native";
import { formatINR } from "@purora/domain";
import { api, ApiError } from "@/lib/api";
import { useProfile } from "@/providers/auth";
import { useCart } from "@/providers/cart";
import { useCatalog } from "@/providers/catalog";
import { useTheme } from "@/providers/theme";
import { Screen } from "@/ui/screen";
import { Button, Card, Empty, ErrorBox, Row, Tap, Text } from "@/ui/primitives";
import { ProductImage } from "@/ui/product-image";
import { usePriceFor } from "@/ui/product-card";

export interface ServerQuote {
  lines: { productId: string; name: string; quantity: number; unitPrice: number; listUnitPrice: number; lineTotal: number }[];
  subtotal: number;
  savings: number;
  deliveryFee: number;
  creditApplied: number;
  total: number;
  mode: "retail" | "wholesale";
}

/** Asks the server to price the cart (the only authoritative prices), debounced as quantities change. */
export function useServerQuote(lines: { productId: string; quantity: number }[], useCredit: boolean) {
  const [state, setState] = useState<{ quote: ServerQuote | null; error: ApiError | null; loading: boolean }>({ quote: null, error: null, loading: false });
  const key = JSON.stringify(lines) + useCredit;
  useEffect(() => {
    if (!lines.length) return setState({ quote: null, error: null, loading: false });
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    const t = setTimeout(() => {
      api<ServerQuote>("/api/v1/quote", { body: { lines, useCredit } })
        .then((quote) => alive && setState({ quote, error: null, loading: false }))
        .catch((error) => alive && setState({ quote: null, error, loading: false }));
    }, 350);
    return () => { alive = false; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

export default function Cart() {
  const { theme } = useTheme();
  const profile = useProfile();
  const cart = useCart();
  const { byId } = useCatalog();
  const priceFor = usePriceFor();
  const isDealer = profile?.role === "dealer";
  const [useCredit, setUseCredit] = useState(false);
  const { quote, error, loading } = useServerQuote(cart.lines, useCredit);
  const step = isDealer ? 5 : 1;
  const blocked = isDealer && profile?.dealer?.status !== "APPROVED";

  if (!cart.lines.length)
    return (
      <Screen bottomInset={90}>
        <Text variant="title">Cart</Text>
        <Empty title="Your cart is empty" body={isDealer ? "Add products in bulk from the wholesale catalogue." : "Find a purifier, filter or spare part to get started."} action={<Button title="Browse the shop" onPress={() => router.push("/(tabs)/shop")} />} />
      </Screen>
    );

  return (
    <Screen bottomInset={90} ambient={isDealer ? "dealer" : "store"}>
      <Row style={{ justifyContent: "space-between", marginBottom: 18 }}>
        <Text variant="title">{isDealer ? "Bulk order" : "Cart"}</Text>
        <Text variant="caption" tone="accent" onPress={() => cart.clear()}>Clear</Text>
      </Row>
      <View style={{ gap: 12 }}>
        {cart.lines.map((l) => {
          const p = byId.get(l.productId);
          if (!p) return null;
          const q = quote?.lines.find((x) => x.productId === l.productId);
          const fallback = priceFor(p, l.quantity);
          const lineError = error?.details && (error.details as any).productId === l.productId ? error.message : null;
          return (
            <Animated.View key={l.productId} exiting={FadeOutLeft} layout={LinearTransition.springify().damping(18)}>
              <Card style={{ flexDirection: "row", gap: 14, padding: 12 }}>
                <Tap onPress={() => router.push({ pathname: "/product/[id]", params: { id: p.id } })}><ProductImage p={p} style={{ width: 84, height: 84 }} rounded={14} /></Tap>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text variant="bodyBold" numberOfLines={2}>{p.name}</Text>
                  <Text variant="caption" tone="muted">{formatINR(q?.unitPrice ?? fallback.unit)} each{isDealer ? ` · min ${p.dealerMinQty}` : ""}</Text>
                  {lineError && <Text variant="caption" tone="bad">{lineError}</Text>}
                  <Row style={{ justifyContent: "space-between", marginTop: 4 }}>
                    <Row gap={2} style={{ borderRadius: 18, borderWidth: 1, borderColor: theme.line }}>
                      <Tap accessibilityLabel="Decrease" onPress={() => cart.set(p.id, l.quantity - step < (isDealer ? p.dealerMinQty : 1) ? 0 : l.quantity - step)} style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center" }}><Minus size={15} color={theme.text} /></Tap>
                      <Text variant="bodyBold" style={{ minWidth: 28, textAlign: "center" }}>{l.quantity}</Text>
                      <Tap accessibilityLabel="Increase" onPress={() => cart.set(p.id, Math.min(p.stock, l.quantity + step))} style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center" }}><Plus size={15} color={theme.text} /></Tap>
                    </Row>
                    <Text variant="bodyBold">{formatINR(q?.lineTotal ?? fallback.unit * l.quantity)}</Text>
                  </Row>
                </View>
                <Tap accessibilityLabel={`Remove ${p.name}`} onPress={() => cart.remove(p.id)} style={{ padding: 4 }}><Trash2 size={17} color={theme.textDim} /></Tap>
              </Card>
            </Animated.View>
          );
        })}
      </View>

      {!isDealer && (profile?.referralCredit ?? 0) > 0 && (
        <Tap onPress={() => setUseCredit(!useCredit)} accessibilityRole="switch" accessibilityState={{ checked: useCredit }} style={{ marginTop: 16 }}>
          <Card style={{ flexDirection: "row", alignItems: "center", gap: 12, borderColor: useCredit ? theme.accent : theme.line }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: theme.accent, backgroundColor: useCredit ? theme.accent : "transparent" }} />
            <View style={{ flex: 1 }}><Text variant="bodyBold">Use referral credit</Text><Text variant="caption" tone="muted">{formatINR(profile!.referralCredit)} available · covers up to 25% of an order</Text></View>
          </Card>
        </Tap>
      )}

      <Card style={{ marginTop: 16, gap: 10 }}>
        {error && !(error.details as any)?.productId && <ErrorBox message={error.message} />}
        <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Subtotal</Text><Text>{quote ? formatINR(quote.subtotal) : "…"}</Text></Row>
        {quote && quote.savings > 0 && <Row style={{ justifyContent: "space-between" }}><Text tone="good">You save</Text><Text tone="good">{formatINR(quote.savings)}</Text></Row>}
        <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Delivery</Text><Text>{quote ? (quote.deliveryFee ? formatINR(quote.deliveryFee) : "Free") : "…"}</Text></Row>
        {quote && quote.creditApplied > 0 && <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Referral credit</Text><Text>−{formatINR(quote.creditApplied)}</Text></Row>}
        <Row style={{ justifyContent: "space-between", marginTop: 4 }}><Text variant="heading">Total</Text><Text variant="price">{quote ? formatINR(quote.total) : loading ? "…" : "—"}</Text></Row>
        <Text variant="caption" tone="dim">Prices are confirmed by PURORA's server and re-checked against live stock when you place the order.</Text>
      </Card>
      <Button style={{ marginTop: 18 }} title={blocked ? "Awaiting dealer approval" : "Checkout"} disabled={!quote || !!error || blocked} loading={loading && !quote} onPress={() => router.push({ pathname: "/checkout", params: { credit: useCredit ? "1" : "0" } })} />
    </Screen>
  );
}
