import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { Check } from "lucide-react-native";
import { Hyperspace } from "@/ui/intro";
import { Button, Tap, Text } from "@/ui/primitives";

export default function OrderSuccess() {
  const { id, number } = useLocalSearchParams<{ id: string; number: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: "#101719", justifyContent: "center" }}>
      <View style={{ position: "absolute", top: 80, left: 0, right: 0 }}><Hyperspace height={420} /></View>
      <View style={{ alignItems: "center", paddingHorizontal: 28, gap: 14 }}>
        <Animated.View entering={ZoomIn.delay(500).springify().damping(12)} style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: "#D7F36A", alignItems: "center", justifyContent: "center" }}>
          <Check size={46} color="#101719" strokeWidth={3} />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(800).duration(600)} style={{ alignItems: "center", gap: 8 }}>
          <Text variant="label" style={{ color: "#82DED4" }}>Order confirmed</Text>
          <Text variant="title" style={{ color: "#F4F2EA", textAlign: "center" }}>{number}</Text>
          <Text style={{ color: "rgba(244,242,234,0.7)", textAlign: "center" }}>It's in PURORA's system now. You'll get updates here and by notification as it moves.</Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(1100).duration(600)} style={{ width: "100%", gap: 10, marginTop: 20 }}>
          <Button variant="signal" title="Track this order" onPress={() => router.replace({ pathname: "/orders/[id]", params: { id } })} />
          <Tap onPress={() => router.replace("/(tabs)")} accessibilityRole="button" style={{ height: 54, borderRadius: 27, borderWidth: 1, borderColor: "rgba(244,242,234,0.25)", alignItems: "center", justifyContent: "center" }}>
            <Text variant="bodyBold" style={{ color: "#F4F2EA" }}>Keep shopping</Text>
          </Tap>
        </Animated.View>
      </View>
    </View>
  );
}
