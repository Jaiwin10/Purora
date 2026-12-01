import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Animated, { FadeIn } from "react-native-reanimated";
import { doc } from "firebase/firestore";
import { Check, ShieldCheck } from "lucide-react-native";
import { formatINR, ORDER_PROGRESS, ORDER_STATUS_LABEL, type OrderStatus } from "@purora/domain";
import { db } from "@/lib/firebase";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useLiveDoc } from "@/lib/hooks";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Badge, Button, Card, Divider, ErrorBox, Row, Skeleton, Tap, Text } from "@/ui/primitives";
import { ProductImage } from "@/ui/product-image";
import { orderTone } from "./index";

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useTheme();
  const { data: o, loading, error } = useLiveDoc<any>(doc(db, "orders", id), [id]);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (loading) return <Screen><Header title="Order" /><Skeleton h={220} r={22} /></Screen>;
  if (error || !o) return <Screen><Header title="Order" /><ErrorBox message={error ?? "Order not found."} /></Screen>;

  const status = o.status as OrderStatus;
  const stepIndex = ORDER_PROGRESS.indexOf(status);
  const canCancel = status === "CONFIRMED" || status === "PENDING_PAYMENT" || status === "PAYMENT_FAILED";
  const canPay = (status === "PENDING_PAYMENT" || status === "PAYMENT_FAILED") && o.paymentMethod === "RAZORPAY" && o.razorpayOrderId;
  const historyAt = (s: OrderStatus) => o.statusHistory.find((h: any) => h.status === s)?.at;

  return (
    <Screen>
      <Header title={o.number} subtitle={`Placed ${dateTime(o.createdAt)}`} right={<Badge label={ORDER_STATUS_LABEL[status]} tone={orderTone(status)} />} />
      {status !== "CANCELLED" && status !== "PAYMENT_FAILED" && status !== "PENDING_PAYMENT" && (
        <Card style={{ gap: 0, marginBottom: 16 }}>
          {ORDER_PROGRESS.map((s, i) => {
            const done = i <= stepIndex;
            return (
              <Animated.View key={s} entering={FadeIn.delay(i * 120)} style={{ flexDirection: "row", gap: 14 }}>
                <View style={{ alignItems: "center" }}>
                  <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: done ? theme.accent : theme.surfaceAlt, alignItems: "center", justifyContent: "center", borderWidth: i === stepIndex ? 3 : 0, borderColor: theme.accentSoft }}>{done && <Check size={14} color={theme.onAccent} />}</View>
                  {i < ORDER_PROGRESS.length - 1 && <View style={{ width: 2, height: 30, backgroundColor: i < stepIndex ? theme.accent : theme.line }} />}
                </View>
                <View style={{ flex: 1, paddingBottom: 12 }}>
                  <Text variant={i === stepIndex ? "bodyBold" : "body"} tone={done ? "text" : "dim"}>{ORDER_STATUS_LABEL[s]}</Text>
                  {historyAt(s) && <Text variant="caption" tone="dim">{dateTime(historyAt(s))}</Text>}
                </View>
              </Animated.View>
            );
          })}
          {o.trackingNumber && <Text variant="caption" tone="muted">Tracking number: {o.trackingNumber}</Text>}
        </Card>
      )}
      {(status === "PENDING_PAYMENT" || status === "PAYMENT_FAILED") && <Card style={{ marginBottom: 16, borderColor: theme.warn + "66" }}><Text variant="bodyBold">Awaiting payment</Text><Text variant="caption" tone="muted">Unpaid online orders are released after 30 minutes.</Text></Card>}

      <Card style={{ gap: 12 }}>
        {o.lines.map((l: any) => (
          <Tap key={l.productId} onPress={() => router.push({ pathname: "/product/[id]", params: { id: l.productId } })}>
            <Row gap={12}>
              <ProductImage p={l} style={{ width: 56, height: 56 }} rounded={12} />
              <View style={{ flex: 1 }}><Text variant="bodyBold" numberOfLines={2}>{l.name}</Text><Text variant="caption" tone="muted">{formatINR(l.unitPrice)} × {l.quantity}</Text></View>
              <Text variant="bodyBold">{formatINR(l.lineTotal)}</Text>
            </Row>
          </Tap>
        ))}
        <Divider />
        <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Delivery</Text><Text>{o.deliveryFee ? formatINR(o.deliveryFee) : "Free"}</Text></Row>
        {o.creditApplied > 0 && <Row style={{ justifyContent: "space-between" }}><Text tone="muted">Referral credit</Text><Text>−{formatINR(o.creditApplied)}</Text></Row>}
        <Row style={{ justifyContent: "space-between" }}><Text variant="heading">Total</Text><Text variant="price">{formatINR(o.total)}</Text></Row>
        <Text variant="caption" tone="dim">{o.paymentMethod === "COD" ? "Pay on delivery" : "Razorpay"} · {String(o.paymentStatus).replaceAll("_", " ").toLowerCase()}{o.razorpayPaymentId ? ` · ${o.razorpayPaymentId}` : ""}</Text>
      </Card>

      <Card style={{ marginTop: 16, gap: 4 }}>
        <Text variant="label" tone="dim">Delivering to</Text>
        <Text variant="bodyBold">{o.address.name} · {o.address.phone}</Text>
        <Text tone="muted">{o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ""}, {o.address.city}, {o.address.state} {o.address.pincode}</Text>
      </Card>

      {actionError && <View style={{ marginTop: 14 }}><ErrorBox message={actionError} /></View>}
      <View style={{ gap: 10, marginTop: 18 }}>
        {canPay && <Button variant="signal" title={`Pay ${formatINR(o.total)}`} onPress={() => router.push({ pathname: "/pay", params: { orderId: o.id, number: o.number, rzpOrderId: o.razorpayOrderId, keyId: o.razorpayKeyId ?? "", amount: String(o.total) } })} />}
        {status === "DELIVERED" && o.lines.some((l: any) => ["ro", "uv", "uf", "multi", "dispenser", "pump"].includes(l.category)) && (
          <Button title="Register in Care Passport" icon={<ShieldCheck size={18} color={theme.bg} />} onPress={() => router.push({ pathname: "/register-appliance", params: { orderId: o.id } })} />
        )}
        {canCancel && <Button variant="danger" title="Cancel order" loading={busy} onPress={async () => {
          setBusy(true); setActionError(null);
          try { await api(`/api/v1/orders/${o.id}/cancel`, { body: {} }); } catch (e: any) { setActionError(e.message); } finally { setBusy(false); }
        }} />}
      </View>
    </Screen>
  );
}
