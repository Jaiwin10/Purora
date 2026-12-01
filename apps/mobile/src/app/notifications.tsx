import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { collection, doc, limit, orderBy, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { ago } from "@/lib/format";
import { useLive } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Card, Empty, Skeleton, Tap, Text } from "@/ui/primitives";

export default function Notifications() {
  const { theme } = useTheme();
  const p = useProfile();
  const { data, loading } = useLive<any>(useMemo(() => (p ? query(collection(db, "notifications"), where("userId", "==", p.uid), orderBy("createdAt", "desc"), limit(60)) : null), [p?.uid]), [p?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen>
      <Header title="Notifications" />
      {loading ? <Skeleton h={80} r={18} /> : data.length === 0 ? <Empty title="You're all caught up" body="Order, service and account updates will appear here." /> : (
        <View style={{ gap: 8 }}>
          {data.map((n) => (
            <Tap key={n.id} onPress={() => {
              if (!n.read) updateDoc(doc(db, "notifications", n.id), { read: true, readAt: serverTimestamp() }).catch(() => undefined);
              if (n.data?.orderId) router.push({ pathname: "/orders/[id]", params: { id: n.data.orderId } });
              else if (n.data?.serviceId) router.push({ pathname: "/service/[id]", params: { id: n.data.serviceId } });
            }}>
              <Card style={{ flexDirection: "row", gap: 12, borderColor: n.read ? theme.line : theme.accent + "88" }}>
                {!n.read && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent, marginTop: 7 }} />}
                <View style={{ flex: 1 }}><Text variant="bodyBold">{n.title}</Text><Text variant="caption" tone="muted">{n.body}</Text><Text variant="caption" tone="dim" style={{ marginTop: 4 }}>{ago(n.createdAt)}</Text></View>
              </Card>
            </Tap>
          ))}
        </View>
      )}
    </Screen>
  );
}
