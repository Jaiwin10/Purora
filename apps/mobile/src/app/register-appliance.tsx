import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { doc } from "firebase/firestore";
import { addMonths } from "@purora/domain";
import { api } from "@/lib/api";
import { db } from "@/lib/firebase";
import { useLiveDoc } from "@/lib/hooks";
import { useCatalog } from "@/providers/catalog";
import { Header, Screen } from "@/ui/screen";
import { Button, Card, ErrorBox, Input, Text } from "@/ui/primitives";
import { Choice } from "@/ui/picker";

const REGISTRABLE = ["ro", "uv", "uf", "multi", "dispenser", "pump"];

export default function RegisterAppliance() {
  const { orderId } = useLocalSearchParams<{ orderId?: string }>();
  const { products } = useCatalog();
  const order = useLiveDoc<any>(orderId ? doc(db, "orders", orderId) : null, [orderId]);
  const fromOrder = order.data?.lines?.filter((l: any) => REGISTRABLE.includes(l.category)) ?? [];
  const options = useMemo(() => (fromOrder.length ? fromOrder.map((l: any) => ({ value: l.productId, label: l.name })) : products.filter((p) => REGISTRABLE.includes(p.category)).map((p) => ({ value: p.id, label: p.name }))), [fromOrder.length, products]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = new Date().toISOString().slice(0, 10);
  const [productId, setProductId] = useState<string | null>(null);
  const [serial, setSerial] = useState("");
  const [purchasedOn, setPurchasedOn] = useState(today);
  const [installedOn, setInstalledOn] = useState(today);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const product = products.find((p) => p.id === (productId ?? options[0]?.value));
  const valid = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

  return (
    <Screen ambient="care">
      <Header title="Register an appliance" subtitle="Creates its Care Passport" />
      <View style={{ gap: 18 }}>
        <Choice label="Appliance" options={options} value={productId ?? options[0]?.value ?? null} onChange={setProductId} />
        <Input label="Serial number (optional)" value={serial} onChangeText={setSerial} autoCapitalize="characters" hint="Usually on a sticker on the side or back." />
        <Input label="Purchase date (YYYY-MM-DD)" value={purchasedOn} onChangeText={setPurchasedOn} error={purchasedOn && !valid(purchasedOn) ? "Use the format 2026-11-30." : null} />
        <Input label="Installation date (YYYY-MM-DD)" value={installedOn} onChangeText={setInstalledOn} error={installedOn && !valid(installedOn) ? "Use the format 2026-11-30." : null} />
        {product && (
          <Card style={{ gap: 6 }}>
            <Text variant="bodyBold">What we'll track</Text>
            <Text variant="caption" tone="muted">Warranty: {product.warrantyMonths} months{valid(purchasedOn) ? `, until ${addMonths(purchasedOn, product.warrantyMonths)}` : ""}.</Text>
            {product.maintenance.map((m) => <Text key={m.label} variant="caption" tone="muted">{m.label}: every {m.intervalMonths} months from installation.</Text>)}
          </Card>
        )}
        {error && <ErrorBox message={error} />}
        <Button title="Create Care Passport" loading={busy} disabled={!product || !valid(purchasedOn) || !valid(installedOn)} onPress={async () => {
          setBusy(true); setError(null);
          try {
            await api("/api/v1/care/registrations", { body: { productId: product!.id, serialNumber: serial || undefined, purchasedOn, installedOn, orderId: orderId || undefined } });
            router.replace("/(tabs)/care");
          } catch (e: any) { setError(e.message); } finally { setBusy(false); }
        }} />
      </View>
    </Screen>
  );
}
