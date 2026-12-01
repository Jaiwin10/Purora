import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { formatINR } from "@purora/domain";
import { useCatalog } from "@/providers/catalog";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Tap, Text } from "@/ui/primitives";
import { ProductImage } from "@/ui/product-image";
import { usePriceFor } from "@/ui/product-card";

export default function Compare() {
  const { theme } = useTheme();
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const { byId } = useCatalog();
  const priceFor = usePriceFor();
  const items = (ids ?? "").split(",").map((id) => byId.get(id)).filter(Boolean) as NonNullable<ReturnType<typeof byId.get>>[];
  const keys = [...new Set(items.flatMap((p) => Object.keys(p.specs)))];
  const colW = 150;
  const Cell = ({ children, head }: { children: React.ReactNode; head?: boolean }) => <View style={{ width: colW, paddingVertical: 10, paddingRight: 10, borderBottomWidth: 1, borderColor: theme.line }}>{typeof children === "string" ? <Text variant={head ? "label" : "caption"} tone={head ? "dim" : "text"}>{children}</Text> : children}</View>;
  return (
    <Screen>
      <Header title="Compare" subtitle={`${items.length} products`} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={{ flexDirection: "row" }}>
            <Cell head>{""}</Cell>
            {items.map((p) => <Cell key={p.id}><Tap onPress={() => router.push({ pathname: "/product/[id]", params: { id: p.id } })}><ProductImage p={p} style={{ width: colW - 12, height: colW - 12 }} /><Text variant="bodyBold" numberOfLines={2} style={{ marginTop: 6 }}>{p.name}</Text></Tap></Cell>)}
          </View>
          <View style={{ flexDirection: "row" }}><Cell head>Price</Cell>{items.map((p) => <Cell key={p.id}><Text variant="bodyBold">{formatINR(priceFor(p).unit)}</Text></Cell>)}</View>
          <View style={{ flexDirection: "row" }}><Cell head>Warranty</Cell>{items.map((p) => <Cell key={p.id}>{`${p.warrantyMonths} months`}</Cell>)}</View>
          {keys.map((k) => <View key={k} style={{ flexDirection: "row" }}><Cell head>{k}</Cell>{items.map((p) => <Cell key={p.id}>{p.specs[k] ?? "—"}</Cell>)}</View>)}
          <View style={{ flexDirection: "row" }}><Cell head>Maintenance</Cell>{items.map((p) => <Cell key={p.id}>{p.maintenance.map((m) => `${m.label}: ${m.intervalMonths} mo`).join("\n") || "—"}</Cell>)}</View>
        </View>
      </ScrollView>
    </Screen>
  );
}
