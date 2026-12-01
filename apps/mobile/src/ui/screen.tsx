import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import { useTheme } from "@/providers/theme";
import { Ambient } from "./ambient";
import { Text, Tap } from "./primitives";

export function Screen({ children, scroll = true, ambient = "store", padded = true, refreshControl, contentStyle, bottomInset = 0 }: {
  children: React.ReactNode;
  scroll?: boolean;
  ambient?: "store" | "dealer" | "care" | "intro" | false;
  padded?: boolean;
  refreshControl?: ScrollViewProps["refreshControl"];
  contentStyle?: object;
  bottomInset?: number;
}) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const pad = { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 + bottomInset, paddingHorizontal: padded ? 20 : 0 };
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {ambient !== false && <Ambient mode={ambient} />}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={[pad, contentStyle]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} refreshControl={refreshControl}>
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, pad, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

export function Header({ title, subtitle, back = true, right }: { title: string; subtitle?: string; back?: boolean; right?: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 }}>
      {back && (
        <Tap onPress={() => (router.canGoBack() ? router.back() : router.replace("/(tabs)"))} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.line, alignItems: "center", justifyContent: "center" }}>
          <ArrowLeft size={20} color={theme.text} />
        </Tap>
      )}
      <View style={{ flex: 1 }}>
        <Text variant="heading" numberOfLines={1}>{title}</Text>
        {subtitle && <Text variant="caption" tone="muted" numberOfLines={1}>{subtitle}</Text>}
      </View>
      {right}
    </View>
  );
}
