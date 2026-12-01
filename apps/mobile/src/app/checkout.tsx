import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Crypto from "expo-crypto";
import { Banknote, CreditCard, MapPin, Plus } from "lucide-react-native";
import { formatINR } from "@purora/domain";
import { api } from "@/lib/api";
import { useProfile } from "@/providers/auth";
import { useCart } from "@/providers/cart";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Button, Card, ErrorBox, Input, Row, Tap, Text } from "@/ui/primitives";
import { useServerQuote } from "./(tabs)/cart";

export default function Checkout() {
  const { theme } = useTheme();
  const profile = useProfile();
  const cart = useCart();
  const { credit } = useLocalSearchParams<{ credit?: string }>();
  const { quote, error: quoteError } = useServerQuote(cart.lines, credit === "1");
  const addresses = profile?.addresses ?? [];
  const [addrIdx, setAddrIdx] = useState(0);
  const [method, setMethod] = useState<"RAZORPAY" | "COD">("RAZORPAY");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One idempotency key per checkout attempt: a double tap or retry can't create two orders.
  const [idempotencyKey] = useState(() => Crypto.randomUUID());
  const address = addresses[addrIdx];

  async function place() {
    if (!address) return setError("Add a delivery address first.");
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ orderId: string; number: string; status: string; total: number; razorpay: null | { keyId: string; orderId: string; amount: number } }>("/api/v1/checkout", {
        body: { lines: cart.lines, address, paymentMethod: method, idempotencyKey, note: note || undefined, useCredit: credit === "1" },
      });
      if (r.razorpay) {
        router.replace({ pathname: "/pay", params: { orderId: r.orderId, number: r.number, rzpOrderId: r.razorpay.orderId, keyId: r.razorpay.keyId, amount: String(r.razorpay.amount) } });
      } else {
        cart.clear();
        router.replace({ pathname: "/order-success", params: { id: r.orderId, number: r.number } });
      }
    } catch (e: any) {
      if (e.code === "PAYMENTS_NOT_CONFIGURED") setMethod("COD");
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const Method = ({ value, title, body, Icon }: { value: "RAZORPAY" | "COD"; title: string; body: string; Icon: typeof CreditCard }) => (
    <Tap onPress={() => setMethod(value)} accessibilityRole="radio" accessibilityState={{ checked: method === value }}>
      <Card style={{ flexDirection: "row", gap: 12, alignItems: "center", borderColor: method === value ? theme.accent : theme.line, borderWidth: method === value ? 1.5 : 1 }}>
        <Icon size={22} color={method === value ? theme.accent : theme.textMuted} />
        <View style={{ flex: 1 }}><Text variant="bodyBold">{title}</Text><Text variant="caption" tone="muted">{body}</Text></View>
        <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.accent, backgroundColor: method === value ? theme.accent : "transparent" }} />
      </Card>
    </Tap>
  );

  return (
    <Screen>
      <Header title="Checkout" subtitle={`${cart.count} item${cart.count === 1 ? "" : "s"}`} />
      <Text variant="label" tone="dim" style={{ marginBottom: 10 }}>Deliver to</Text>
      <View style={{ gap: 10 }}>
        {addresses.map((a, i) => (
          <Tap key={i} onPress={() => setAddrIdx(i)} accessibilityRole="radio" accessibilityState={{ checked: i === addrIdx }}>
            <Card style={{ flexDirection: "row", gap: 12, borderColor: i === addrIdx ? theme.accent : theme.line, borderWidth: i === addrIdx ? 1.5 : 1 }}>
              <MapPin size={20} color={i === addrIdx ? theme.accent : theme.textMuted} />
              <View style={{ flex: 1 }}>
                <Text variant="bodyBold">{a.label} · {a.name}</Text>
                <Text variant="caption" tone="muted">{a.line1}{a.line2 ? `, ${a.line2}` : ""}, {a.city} {a.pincode}</Text>
                <Text variant="caption" tone="dim">{a.phone}</Text>
              </View>
            </Card>
          </Tap>
        ))}
        <Button variant="ghost" small title="Add a new address" icon={<Plus size={16} color={theme.text} />} onPress={() => router.push({ pathname: "/address", params: { returnTo: "checkout" } })} />
      </View>

      <Text variant="label" tone="dim" style={{ marginTop: 26, marginBottom: 10 }}>Payment</Text>
      <View style={{ gap: 10 }}>
        <Method value="RAZORPAY" title="Pay online" body="UPI, cards or netbanking via Razorpay (test mode)" Icon={CreditCard} />
        <Method value="COD" title="Pay on delivery" body="Cash or UPI when your order arrives" Icon={Banknote} />
      </View>

      <View style={{ marginTop: 20 }}><Input label="Note for delivery (optional)" value={note} onChangeText={setNote} maxLength={300} /></View>

      <Card style={{ marginTop: 20, gap: 8 }}>
        {quoteError && <ErrorBox message={quoteError.message} />}
        <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Subtotal</Text><Text>{quote ? formatINR(quote.subtotal) : "…"}</Text></Row>
        <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Delivery</Text><Text>{quote ? (quote.deliveryFee ? formatINR(quote.deliveryFee) : "Free") : "…"}</Text></Row>
        {quote && quote.creditApplied > 0 && <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Referral credit</Text><Text>−{formatINR(quote.creditApplied)}</Text></Row>}
        <Row style={{ justifyContent: "space-between" }}><Text variant="heading">To pay</Text><Text variant="price">{quote ? formatINR(quote.total) : "…"}</Text></Row>
      </Card>
      {error && <View style={{ marginTop: 14 }}><ErrorBox message={error} /></View>}
      <Button style={{ marginTop: 18 }} variant="signal" title={method === "COD" ? "Place order" : "Continue to payment"} loading={busy} disabled={!quote || !address} onPress={place} />
    </Screen>
  );
}
