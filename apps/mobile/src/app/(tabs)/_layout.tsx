import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router } from "expo-router";
import Tabs from "expo-router/tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Home, LayoutGrid, ShoppingBag, ShieldCheck, Sparkles, UserRound, Wrench } from "lucide-react-native";
import { useAuth } from "@/providers/auth";
import { useCart } from "@/providers/cart";
import { useTheme } from "@/providers/theme";
import { Tap, Text } from "@/ui/primitives";
import { palette } from "@/ui/tokens";

const ICONS: Record<string, typeof Home> = { index: Home, shop: LayoutGrid, cart: ShoppingBag, care: ShieldCheck, jobs: Wrench, profile: UserRound };
const LABELS: Record<string, string> = { index: "Home", shop: "Shop", cart: "Cart", care: "Care", jobs: "Jobs", profile: "You" };

function TabBar({ state, descriptors, admin }: any) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { count } = useCart();
  return (
    <View style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 10, height: 66, borderRadius: 33, backgroundColor: theme.scheme === "dark" ? "rgba(24,27,30,0.94)" : "rgba(255,255,255,0.95)", borderWidth: 1, borderColor: theme.line, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 }}>
      {state.routes.map((route: any, i: number) => {
        if (descriptors[route.key].options.href === null) return null;
        const focused = state.index === i;
        const Icon = admin && route.name === "index" ? Sparkles : ICONS[route.name] ?? Home;
        const label = admin && route.name === "index" ? "Studio" : LABELS[route.name];
        return (
          <Tap key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}
            onPress={() => { if (!focused) router.navigate((route.name === "index" ? "/(tabs)" : `/(tabs)/${route.name}`) as never); }}
            style={{ flex: 1, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", overflow: "hidden", flexDirection: "row", gap: 6 }}>
            {focused && <LinearGradient colors={[palette.lime, palette.aqua]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />}
            <Icon size={20} color={focused ? palette.ink : theme.textMuted} />
            {focused && <Text variant="caption" style={{ color: palette.ink, fontFamily: "Manrope_700Bold" }}>{label}</Text>}
            {route.name === "cart" && count > 0 && (
              <View style={{ position: "absolute", top: 6, right: focused ? 6 : 14, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: palette.apricot, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
                <Text variant="caption" style={{ fontSize: 10.5, color: theme.onSignal, fontFamily: "Manrope_700Bold" }}>{count > 99 ? "99+" : count}</Text>
              </View>
            )}
          </Tap>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const auth = useAuth();
  if (auth.status === "signedOut") return <Redirect href="/sign-in" />;
  if (auth.status === "needsProfile") return <Redirect href="/sign-up?step=profile" />;
  const role = auth.profile?.role;
  const tech = role === "technician";
  const admin = role === "admin";
  return (
    <Tabs tabBar={(p: any) => <TabBar {...p} admin={admin} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="shop" options={{ href: tech ? null : undefined }} />
      <Tabs.Screen name="cart" options={{ href: tech || admin ? null : undefined }} />
      <Tabs.Screen name="care" options={{ href: tech || admin ? null : undefined }} />
      <Tabs.Screen name="jobs" options={{ href: tech ? undefined : null }} />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
