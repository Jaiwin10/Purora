import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { SERVICE_TYPE_LABEL, type ServiceType } from "@purora/domain";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { useLive } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { Screen } from "@/ui/screen";
import { Badge, Card, Empty, ErrorBox, Row, Skeleton, Tap, Text } from "@/ui/primitives";

export function JobsList({ uid }: { uid: string }) {
  const q = useMemo(() => query(collection(db, "serviceRequests"), where("technicianId", "==", uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(50)), [uid]);
  const { data, loading, error } = useLive<any>(q, [uid]);
  if (loading) return <Skeleton h={120} r={20} />;
  if (error) return <ErrorBox message={error} />;
  const open = data.filter((j) => j.status === "ASSIGNED" || j.status === "IN_PROGRESS");
  const done = data.filter((j) => j.status === "COMPLETED");
  if (!data.length) return <Empty title="No jobs assigned" body="New assignments appear here and arrive as a notification." />;
  const Item = ({ j }: { j: any }) => (
    <Tap onPress={() => router.push({ pathname: "/service/[id]", params: { id: j.id } })} accessibilityRole="button">
      <Card style={{ gap: 6 }}>
        <Row style={{ justifyContent: "space-between" }}><Text variant="bodyBold">{SERVICE_TYPE_LABEL[j.type as ServiceType]}</Text><Badge label={j.status.replaceAll("_", " ").toLowerCase()} tone={j.status === "IN_PROGRESS" ? "warn" : j.status === "COMPLETED" ? "good" : "info"} /></Row>
        <Text variant="caption" tone="muted">{j.ticket} · {j.productName}</Text>
        <Text variant="caption">{j.date} · {j.window} · {j.address?.city}</Text>
      </Card>
    </Tap>
  );
  return (
    <View style={{ gap: 10 }}>
      <Text variant="label" tone="dim">Open · {open.length}</Text>
      {open.map((j) => <Item key={j.id} j={j} />)}
      {done.length > 0 && <Text variant="label" tone="dim" style={{ marginTop: 14 }}>Completed · {done.length}</Text>}
      {done.slice(0, 10).map((j) => <Item key={j.id} j={j} />)}
    </View>
  );
}

export default function Jobs() {
  const profile = useProfile();
  return <Screen ambient="care" bottomInset={90}><Text variant="title" style={{ marginBottom: 16 }}>Jobs</Text>{profile && <JobsList uid={profile.uid} />}</Screen>;
}
