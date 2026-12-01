import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, TextInput, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowUpDown, Scale, Search, X } from "lucide-react-native";
import { CATEGORIES, retailUnitPrice, type Product } from "@purora/domain";
import { useCatalog } from "@/providers/catalog";
import { useTheme } from "@/providers/theme";
import { Ambient } from "@/ui/ambient";
import { Chip, Empty, ErrorBox, Row, Skeleton, Tap, Text } from "@/ui/primitives";
import { ProductCard } from "@/ui/product-card";
import { font } from "@/ui/tokens";

const SORTS = [
  { key: "featured", label: "Featured" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
  { key: "name", label: "Name" },
] as const;
const SOURCES = [
  { key: "municipal", label: "Municipal supply" },
  { key: "borewell", label: "Borewell" },
  { key: "tanker", label: "Tanker" },
] as const;
const PAGE = 12;

export default function Shop() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ category?: string; focus?: string }>();
  const { products, loading, error } = useCatalog();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState(params.category ?? "all");
  const [source, setSource] = useState<string | null>(null);
  const [sort, setSort] = useState<(typeof SORTS)[number]["key"]>("featured");
  const [limit, setLimit] = useState(PAGE);
  const [compare, setCompare] = useState<string[]>([]);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => { if (params.category) setCat(params.category); }, [params.category]);
  useEffect(() => { if (params.focus) setTimeout(() => inputRef.current?.focus(), 300); }, [params.focus]);
  useEffect(() => setLimit(PAGE), [q, cat, source, sort]);

  const results = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    let list = products.filter((p) => (cat === "all" || p.category === cat) && terms.every((t) => `${p.name} ${p.brand} ${p.sku} ${p.category} ${p.tagline}`.toLowerCase().includes(t)));
    if (source) list = list.filter((p) => p.sizing?.sources.includes(source as "municipal"));
    const by: Record<string, (a: Product, b: Product) => number> = {
      featured: (a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name),
      "price-asc": (a, b) => retailUnitPrice(a) - retailUnitPrice(b),
      "price-desc": (a, b) => retailUnitPrice(b) - retailUnitPrice(a),
      name: (a, b) => a.name.localeCompare(b.name),
    };
    return [...list].sort(by[sort]);
  }, [products, q, cat, source, sort]);

  const colW = (width - 20 * 2 - 14) / 2;
  const showSource = ["all", "ro", "uv", "uf", "multi"].includes(cat);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <Ambient />
      <FlatList
        data={results.slice(0, limit)}
        keyExtractor={(p) => p.id}
        numColumns={2}
        columnWrapperStyle={{ gap: 14, paddingHorizontal: 20 }}
        contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120, gap: 22 }}
        onEndReached={() => setLimit((l) => Math.min(results.length, l + PAGE))}
        onEndReachedThreshold={0.6}
        initialNumToRender={6}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <View style={{ paddingHorizontal: 20, gap: 14 }}>
              <Text variant="title">Shop</Text>
              <Row style={{ height: 52, borderRadius: 26, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 16 }}>
                <Search size={19} color={theme.textMuted} />
                <TextInput ref={inputRef} value={q} onChangeText={setQ} placeholder="Search by name, brand or SKU" placeholderTextColor={theme.textDim} style={{ flex: 1, color: theme.text, fontFamily: font.text, fontSize: 15 }} returnKeyType="search" accessibilityLabel="Search products" />
                {!!q && <Tap onPress={() => setQ("")} accessibilityLabel="Clear search"><X size={18} color={theme.textMuted} /></Tap>}
              </Row>
            </View>
            <FlatList horizontal data={[{ id: "all", name: "All" }, ...CATEGORIES]} keyExtractor={(c) => c.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 8 }}
              renderItem={({ item }) => <Chip label={item.name} active={cat === item.id} onPress={() => setCat(item.id)} />} />
            {showSource && (
              <View style={{ paddingHorizontal: 20, gap: 8 }}>
                <Text variant="label" tone="dim">Your water source</Text>
                <Row style={{ flexWrap: "wrap" }}>
                  {SOURCES.map((s) => <Chip key={s.key} label={s.label} active={source === s.key} onPress={() => setSource(source === s.key ? null : s.key)} />)}
                </Row>
                {source && <Text variant="caption" tone="muted">Showing purifiers rated for {source} water. Measured TDS helps narrow the choice, but it isn't a safety test on its own — get water tested if you're unsure.</Text>}
              </View>
            )}
            <Row style={{ paddingHorizontal: 20, justifyContent: "space-between" }}>
              <Text variant="caption" tone="muted">{loading ? "Loading…" : `${results.length} products`}</Text>
              <Tap onPress={() => setSort(SORTS[(SORTS.findIndex((s) => s.key === sort) + 1) % SORTS.length]!.key)} accessibilityRole="button" accessibilityLabel={`Sort: ${SORTS.find((s) => s.key === sort)!.label}`}>
                <Row gap={6}><ArrowUpDown size={15} color={theme.accent} /><Text variant="caption" tone="accent">{SORTS.find((s) => s.key === sort)!.label}</Text></Row>
              </Tap>
            </Row>
            {error && <View style={{ paddingHorizontal: 20 }}><ErrorBox message="Couldn't load the catalogue. Pull to retry when you're back online." /></View>}
          </View>
        }
        ListEmptyComponent={loading ? (
          <View style={{ flexDirection: "row", gap: 14, paddingHorizontal: 20 }}>{[0, 1].map((i) => <View key={i} style={{ flex: 1, gap: 10 }}><Skeleton h={190} r={22} /><Skeleton h={14} w="70%" /><Skeleton h={14} w="40%" /></View>)}</View>
        ) : <Empty title="Nothing matches" body="Try a different word or clear the filters." />}
        renderItem={({ item, index }) => (
          <View>
            <ProductCard p={item} width={colW} index={index % PAGE} />
            {["ro", "uv", "uf", "multi", "dispenser"].includes(item.category) && (
              <Tap onPress={() => setCompare((c) => (c.includes(item.id) ? c.filter((x) => x !== item.id) : c.length >= 3 ? c : [...c, item.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: compare.includes(item.id) }} style={{ marginTop: 6 }}>
                <Row gap={6}><Scale size={14} color={compare.includes(item.id) ? theme.accent : theme.textDim} /><Text variant="caption" tone={compare.includes(item.id) ? "accent" : "dim"}>{compare.includes(item.id) ? "Comparing" : "Compare"}</Text></Row>
              </Tap>
            )}
          </View>
        )}
      />
      {compare.length > 0 && (
        <View style={{ position: "absolute", left: 20, right: 20, bottom: insets.bottom + 88 }}>
          <Tap onPress={() => router.push({ pathname: "/compare", params: { ids: compare.join(",") } })} style={{ height: 52, borderRadius: 26, backgroundColor: theme.signal, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }} accessibilityRole="button">
            <Scale size={18} color={theme.onSignal} />
            <Text variant="bodyBold" style={{ color: theme.onSignal }}>Compare {compare.length} {compare.length === 1 ? "product" : "products"}{compare.length < 2 ? " (pick 2–3)" : ""}</Text>
          </Tap>
        </View>
      )}
    </View>
  );
}
