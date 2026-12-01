import { useEffect } from "react";
import { AppState, StyleSheet, useWindowDimensions } from "react-native";
import { Canvas, Circle, RadialGradient, vec } from "@shopify/react-native-skia";
import { cancelAnimation, Easing, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { useTheme } from "@/providers/theme";

/**
 * The living background: three soft light fields drifting on long, offset cycles (40–70 s) so the
 * motion never reads as a loop. Low contrast, behind everything, paused when the app is backgrounded
 * and static when the OS asks for reduced motion.
 */
export function Ambient({ mode = "store" }: { mode?: "store" | "dealer" | "care" | "intro" }) {
  const { theme } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const t1 = useSharedValue(0), t2 = useSharedValue(0), t3 = useSharedValue(0);

  useEffect(() => {
    const start = () => {
      if (reduce) return;
      const loop = (sv: typeof t1, ms: number) => (sv.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }), -1, true));
      loop(t1, 46000); loop(t2, 58000); loop(t3, 71000);
    };
    const stop = () => [t1, t2, t3].forEach((sv) => cancelAnimation(sv));
    start();
    const sub = AppState.addEventListener("change", (s) => (s === "active" ? start() : stop()));
    return () => { stop(); sub.remove(); };
  }, [reduce, t1, t2, t3]);

  const intensity = mode === "dealer" ? 0.7 : mode === "care" ? 0.85 : 1;
  const c1 = useDerivedValue(() => vec(W * (-0.1 + 0.5 * t1.value), H * (0.05 + 0.25 * t1.value)));
  const c2 = useDerivedValue(() => vec(W * (1.1 - 0.45 * t2.value), H * (0.35 + 0.2 * t2.value)));
  const c3 = useDerivedValue(() => vec(W * (0.2 + 0.5 * t3.value), H * (1.05 - 0.25 * t3.value)));
  const [a, b, c] = theme.ambient;

  return (
    <Canvas style={StyleSheet.flatten([StyleSheet.absoluteFill, { opacity: intensity }])} pointerEvents="none">
      <Circle c={c1} r={W * 0.95}><RadialGradient c={c1} r={W * 0.95} colors={[a!, "transparent"]} /></Circle>
      <Circle c={c2} r={W * 0.85}><RadialGradient c={c2} r={W * 0.85} colors={[b!, "transparent"]} /></Circle>
      <Circle c={c3} r={W * 0.8}><RadialGradient c={c3} r={W * 0.8} colors={[c!, "transparent"]} /></Circle>
    </Canvas>
  );
}
