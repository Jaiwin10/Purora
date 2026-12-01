import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { formatINR, ORDER_STATUS_LABEL, type OrderStatus } from "@purora/domain";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { ago } from "@/lib/format";
import { useLive } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { Header, Screen } from "@/ui/screen";
import { Badge, Card, Empty, ErrorBox, Row, Skeleton, Tap, Text, Button } from "@/ui/primitives";
import { ProductImage } from "@/ui/product-image";

export const orderTone = (s: string) => (({ DELIVERED: "good", CANCELLED: "bad", PAYMENT_FAILED: "bad", PROCESSING: "warn", SHIPPED: "info", CONFIRMED: "info" } as Record<string, any>)[s] ?? "neutral");

export default function Orders() {
  const profile = useProfile();
  const q = useMemo(() => (profile ? query(collection(db, "orders"), where("userId", "==", profile.uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(50)) : null), [profile?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading, error } = useLive<any>(q, [profile?.uid]);
  return (
    <Screen>
      <Header title="Your orders" subtitle="Updates arrive here in real time" />
      {loading ? <View style={{ gap: 12 }}>{[0, 1, 2].map((i) => <Skeleton key={i} h={96} r={20} />)}</View> : error ? <ErrorBox message={error} /> : data.length === 0 ? (
        <Empty title="No orders yet" body="When you place an order it'll show up here." action={<Button title="Start shopping" onPress={() => router.replace("/(tabs)/shop")} />} />
      ) : (
        <View style={{ gap: 12 }}>
          {data.map((o) => (
            <Tap key={o.id} onPress={() => router.push({ pathname: "/orders/[id]", params: { id: o.id } })} accessibilityRole="button">
              <Card style={{ gap: 10 }}>
                <Row style={{ justifyContent: "space-between" }}>
                  <Text variant="bodyBold">{o.number}</Text>
                  <Badge label={ORDER_STATUS_LABEL[o.status as OrderStatus]} tone={orderTone(o.status)} />
                </Row>
                <Row>
                  {o.lines.slice(0, 4).map((l: any) => <ProductImage key={l.productId} p={l} style={{ width: 44, height: 44 }} rounded={10} />)}
                  <View style={{ flex: 1, alignItems: "flex-end" }}><Text variant="price" style={{ fontSize: 17 }}>{formatINR(o.total)}</Text><Text variant="caption" tone="dim">{o.itemCount} item{o.itemCount === 1 ? "" : "s"} · {ago(o.createdAt)}</Text></View>
                </Row>
              </Card>
            </Tap>
          ))}
        </View>
      )}
    </Screen>
  );
}
