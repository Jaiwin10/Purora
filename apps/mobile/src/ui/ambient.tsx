import { useCallback } from "react";
import { AppState, StyleSheet, useWindowDimensions } from "react-native";
import { useFocusEffect } from "expo-router";
import { Canvas, Circle, Path, RadialGradient, Skia, vec } from "@shopify/react-native-skia";
import { cancelAnimation, Easing, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import { useTheme } from "@/providers/theme";

/**
 * The living background: four aurora light fields on continuous Lissajous orbits plus two slow liquid
 * waves. Integer frequencies make every 30 s loop seamless, so the motion never ping-pongs or resets.
 * Runs only while its screen is focused and the app is in the foreground; static with reduced motion.
 */
const LOOP_MS = 30000;
type Orbit = { cx: number; cy: number; rx: number; ry: number; fx: number; fy: number; phase: number; r: number };
const ORBITS: Orbit[] = [
  { cx: 0.2, cy: 0.16, rx: 0.32, ry: 0.12, fx: 1, fy: 2, phase: 0, r: 0.95 },
  { cx: 0.82, cy: 0.42, rx: 0.26, ry: 0.18, fx: -1, fy: 1, phase: 0.3, r: 0.85 },
  { cx: 0.3, cy: 0.86, rx: 0.3, ry: 0.1, fx: 2, fy: -1, phase: 0.6, r: 0.8 },
  { cx: 0.65, cy: 0.66, rx: 0.24, ry: 0.2, fx: -2, fy: 1, phase: 0.15, r: 0.55 },
];

function Orb({ o, t, W, H, color }: { o: Orbit; t: SharedValue<number>; W: number; H: number; color: string }) {
  const c = useDerivedValue(() => {
    const a = 2 * Math.PI * (o.fx * t.value + o.phase);
    const b = 2 * Math.PI * (o.fy * t.value + o.phase);
    return vec(W * (o.cx + o.rx * Math.cos(a)), H * (o.cy + o.ry * Math.sin(b)));
  });
  const r = W * o.r;
  return (
    <Circle c={c} r={r}>
      <RadialGradient c={c} r={r} colors={[color, "transparent"]} />
    </Circle>
  );
}

function Wave({ t, W, H, y, amp, len, speed, color }: { t: SharedValue<number>; W: number; H: number; y: number; amp: number; len: number; speed: number; color: string }) {
  const path = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    b.moveTo(0, H);
    for (let x = 0; x <= W + 30; x += 30) b.lineTo(x, H * y + amp * Math.sin(2 * Math.PI * (x / len + speed * t.value)));
    b.lineTo(W + 30, H);
    b.close();
    return b.detach();
  });
  return <Path path={path} color={color} />;
}

export function Ambient({ mode = "store" }: { mode?: "store" | "dealer" | "care" | "intro" }) {
  const { theme } = useTheme();
  const { width: W, height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const t = useSharedValue(0);

  useFocusEffect(
    useCallback(() => {
      const start = () => {
        if (reduce) return;
        const from = t.value % 1;
        t.value = from;
        t.value = withRepeat(withTiming(from + 1, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
      };
      const stop = () => cancelAnimation(t);
      start();
      const sub = AppState.addEventListener("change", (s) => (s === "active" ? start() : stop()));
      return () => {
        stop();
        sub.remove();
      };
    }, [reduce, t]),
  );

  const intensity = mode === "dealer" ? 0.75 : mode === "care" ? 0.85 : 1;
  const [w1, w2] = theme.waves;
  return (
    <Canvas style={StyleSheet.flatten([StyleSheet.absoluteFill, { opacity: intensity }])} pointerEvents="none">
      {ORBITS.map((o, i) => (
        <Orb key={i} o={o} t={t} W={W} H={H} color={theme.ambient[i]!} />
      ))}
      <Wave t={t} W={W} H={H} y={0.8} amp={22} len={W * 0.95} speed={1} color={w1!} />
      <Wave t={t} W={W} H={H} y={0.86} amp={15} len={W * 0.6} speed={-2} color={w2!} />
    </Canvas>
  );
}
