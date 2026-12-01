import { FlatList, View } from "react-native";
import { useTheme } from "@/providers/theme";
import { Text, Tap } from "./primitives";

/** Horizontal single-choice selector used for dates, slots and service types. */
export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; sub?: string }[]; value: T | null; onChange: (v: T) => void }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text variant="label" tone="dim">{label}</Text>
      <FlatList horizontal data={options} keyExtractor={(o) => o.value} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}
        renderItem={({ item }) => {
          const active = item.value === value;
          return (
            <Tap onPress={() => onChange(item.value)} accessibilityRole="radio" accessibilityState={{ checked: active }} style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1.5, borderColor: active ? theme.accent : theme.line, backgroundColor: active ? theme.accentSoft : theme.surface, minWidth: 74, alignItems: "center" }}>
              <Text variant="bodyBold" style={{ fontSize: 14 }}>{item.label}</Text>
              {item.sub && <Text variant="caption" tone="muted">{item.sub}</Text>}
            </Tap>
          );
        }} />
    </View>
  );
}
