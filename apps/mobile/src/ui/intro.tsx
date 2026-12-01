import { useEffect, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import {
  Canvas, Circle, ColorMatrix, Group, Image as SkImage, LinearGradient, Mask, Paint, Path, RadialGradient, Rect, RoundedRect, Blur, Skia, useImage, vec,
} from "@shopify/react-native-skia";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing, FadeIn, runOnJS, useAnimatedStyle, useDerivedValue, useFrameCallback, useReducedMotion, useSharedValue, withDelay, withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Text, Tap } from "./primitives";
import { palette } from "./tokens";

const MAX_BLOBS = 48;
const REVEAL_DISTANCE = 1400; // px of finger travel that completes the liquid reveal

/**
 * PURORA's opening sequence. All motion happens around the official logo, which is only ever
 * uniformly scaled, faded and clipped — never redrawn, warped or recoloured.
 *  1. Emergence: the logo rises out of a dark field with a slow light bloom.
 *  2. Liquid reveal: the user's finger paints a liquid trail (metaball: blur + alpha threshold)
 *     that unmasks an aqua light field behind the logo. Driven by real touch input.
 *  3. Camera zoom: the logo becomes the focal point; the camera pushes into it while a circular
 *     portal opens from the droplet, and we pass through its plane into the app.
 */
export function CinematicIntro({ onDone }: { onDone: () => void }) {
  const { width: W, height: H } = useWindowDimensions();
  const logo = useImage(require("../../assets/brand/purora-tile.png"));
  const reduce = useReducedMotion();
  const [stage, setStage] = useState<"emerge" | "reveal" | "zoom">("emerge");

  const emerge = useSharedValue(0);
  const travelled = useSharedValue(0);
  const zoom = useSharedValue(0);
  const blobsX = useSharedValue<number[]>([]);
  const blobsY = useSharedValue<number[]>([]);
  const blobsR = useSharedValue<number[]>([]);
  const blobsLife = useSharedValue<number[]>([]);
  const last = useSharedValue({ x: 0, y: 0 });

  const size = Math.min(W * 0.52, 240);
  const cx = W / 2;
  const cy = H * 0.42;
  // The droplet sits slightly above the tile's centre; the portal opens from there.
  const portal = { x: cx, y: cy - size * 0.1 };

  useEffect(() => {
    if (reduce) {
      emerge.value = 1;
      setStage("reveal");
      return;
    }
    emerge.value = withTiming(1, { duration: 1900, easing: Easing.out(Easing.exp) }, (f) => f && runOnJS(setStage)("reveal"));
  }, [reduce, emerge]);

  const finish = () => {
    setStage("zoom");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    zoom.value = withTiming(1, { duration: reduce ? 350 : 1700, easing: Easing.bezier(0.7, 0, 0.2, 1) }, (f) => f && runOnJS(onDone)());
  };

  // Decay the trail each frame (UI thread).
  useFrameCallback(() => {
    if (!blobsLife.value.length) return;
    const lx: number[] = [], ly: number[] = [], lr: number[] = [], ll: number[] = [];
    for (let i = 0; i < blobsLife.value.length; i++) {
      const life = blobsLife.value[i]! - 0.011;
      if (life > 0) { lx.push(blobsX.value[i]!); ly.push(blobsY.value[i]!); lr.push(blobsR.value[i]!); ll.push(life); }
    }
    blobsX.value = lx; blobsY.value = ly; blobsR.value = lr; blobsLife.value = ll;
  });

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => { last.value = { x: e.x, y: e.y }; })
    .onUpdate((e) => {
      if (stage !== "reveal") return;
      const d = Math.hypot(e.x - last.value.x, e.y - last.value.y);
      last.value = { x: e.x, y: e.y };
      travelled.value = Math.min(REVEAL_DISTANCE, travelled.value + d);
      const r = 34 + Math.min(d, 40) * 1.4;
      const take = (arr: number[], v: number) => [...arr.slice(-(MAX_BLOBS - 1)), v];
      blobsX.value = take(blobsX.value, e.x);
      blobsY.value = take(blobsY.value, e.y);
      blobsR.value = take(blobsR.value, r);
      blobsLife.value = take(blobsLife.value, 1);
      if (travelled.value >= REVEAL_DISTANCE) runOnJS(finish)();
    });

  const trail = useDerivedValue(() => {
    const b = Skia.PathBuilder.Make();
    for (let i = 0; i < blobsX.value.length; i++) b.addCircle(blobsX.value[i]!, blobsY.value[i]!, blobsR.value[i]! * (0.55 + 0.45 * blobsLife.value[i]!));
    return b.detach();
  });

  const revealAmount = useDerivedValue(() => travelled.value / REVEAL_DISTANCE);
  // Camera: logo scale rises quickly towards the end (ease-in on z), never non-uniform.
  const logoScale = useDerivedValue(() => (0.78 + 0.22 * emerge.value) * (1 + Math.pow(zoom.value, 2.6) * 26));
  const logoOpacity = useDerivedValue(() => emerge.value * (1 - Math.max(0, (zoom.value - 0.72) / 0.28)));
  const logoTransform = useDerivedValue(() => [
    { translateX: portal.x }, { translateY: portal.y + (1 - emerge.value) * 40 }, { scale: logoScale.value }, { translateX: -portal.x }, { translateY: -portal.y },
  ]);
  const bloomR = useDerivedValue(() => size * (0.6 + 1.4 * emerge.value) + revealAmount.value * W * 0.6);
  const bloomOpacity = useDerivedValue(() => 0.25 + 0.55 * revealAmount.value);
  const portalR = useDerivedValue(() => Math.pow(Math.max(0, (zoom.value - 0.45) / 0.55), 1.8) * Math.hypot(W, H));
  const fieldShift = useDerivedValue(() => [{ scale: 1 + zoom.value * 0.6 }]);
  const portalOpacity = useDerivedValue(() => Math.min(1, zoom.value * 1.4));

  const uiStyle = useAnimatedStyle(() => ({ opacity: (1 - zoom.value * 3) * emerge.value }));

  return (
    <View style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={pan}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Rect x={0} y={0} width={W} height={H} color={palette.ink} />
          {/* Depth field: faint concentric light that scales with the camera push. */}
          <Group origin={vec(portal.x, portal.y)} transform={fieldShift}>
            <Circle c={vec(portal.x, portal.y)} r={bloomR} opacity={bloomOpacity}>
              <RadialGradient c={vec(portal.x, portal.y)} r={W} colors={["rgba(185,168,255,0.5)", "rgba(111,227,211,0.16)", "transparent"]} />
            </Circle>
          </Group>

          {/* Liquid reveal: metaball trail (blur → alpha threshold) masks an aqua/mineral light field. */}
          <Mask
            mode="luminance"
            mask={
              <Group layer={<Paint><Blur blur={18} /><ColorMatrix matrix={[1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 22, -9]} /></Paint>}>
                <Rect x={0} y={0} width={W} height={H} color="black" />
                <Path path={trail} color="white" />
              </Group>
            }
          >
            <Rect x={0} y={0} width={W} height={H}>
              <LinearGradient start={vec(0, 0)} end={vec(W, H)} colors={["#3A2C6E", "#6FE3D3", "#B9A8FF", "#FFB38A"]} />
            </Rect>
          </Mask>

          {/* The official logo — exact asset, uniformly scaled only. */}
          {logo && (
            <Group transform={logoTransform} opacity={logoOpacity}>
              <RoundedRect x={cx - size / 2} y={cy - size / 2 + 18} width={size} height={size} r={size * 0.2} color="rgba(0,0,0,0.55)">
                <Blur blur={26} />
              </RoundedRect>
              <SkImage image={logo} x={cx - size / 2} y={cy - size / 2} width={size} height={size * (860 / 868)} fit="contain" />
            </Group>
          )}

          {/* Portal: a circle opening from the droplet, revealing the app surface behind. */}
          <Circle c={vec(portal.x, portal.y)} r={portalR} color={palette.porcelain} opacity={portalOpacity} />
        </Canvas>
      </GestureDetector>

      <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { justifyContent: "flex-end", paddingBottom: 64, paddingHorizontal: 28 }, uiStyle]}>
        {stage !== "zoom" && (
          <Animated.View entering={FadeIn.delay(reduce ? 0 : 1600).duration(700)} style={{ alignItems: "center", gap: 18 }}>
            <Text variant="label" style={{ color: palette.aqua }}>The operating system for clean water</Text>
            <Text variant="title" style={{ color: palette.porcelain, textAlign: "center" }}>{reduce ? "Welcome to PURORA" : "Draw through the water"}</Text>
            <Text style={{ color: "rgba(244,242,234,0.62)", textAlign: "center", maxWidth: 300 }}>{reduce ? "Tap enter to continue." : "Move your finger across the screen to let the light in."}</Text>
            <RevealMeter progress={revealAmount} />
            <View style={{ flexDirection: "row", gap: 12, marginTop: 6 }}>
              <Tap onPress={onDone} accessibilityRole="button" accessibilityLabel="Skip introduction" style={{ height: 46, paddingHorizontal: 22, borderRadius: 23, borderWidth: 1, borderColor: "rgba(244,242,234,0.25)", justifyContent: "center" }}>
                <Text variant="bodyBold" style={{ color: palette.porcelain }}>Skip</Text>
              </Tap>
              <Tap onPress={finish} accessibilityRole="button" accessibilityLabel="Enter PURORA" style={{ height: 46, paddingHorizontal: 26, borderRadius: 23, backgroundColor: palette.aqua, justifyContent: "center" }}>
                <Text variant="bodyBold" style={{ color: palette.ink }}>Enter</Text>
              </Tap>
            </View>
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

function RevealMeter({ progress }: { progress: { value: number } }) {
  const style = useAnimatedStyle(() => ({ width: `${Math.round(progress.value * 100)}%` }));
  return (
    <View style={{ width: 160, height: 3, borderRadius: 2, backgroundColor: "rgba(244,242,234,0.14)", overflow: "hidden" }} accessibilityElementsHidden>
      <Animated.View style={[{ height: 3, backgroundColor: palette.aqua }, style]} />
    </View>
  );
}

/** Order-confirmed hyperspace streaks (signature effect #7), Skia only, ~1.6 s then settles. */
export function Hyperspace({ height = 320 }: { height?: number }) {
  const { width: W } = useWindowDimensions();
  const reduce = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = reduce ? 1 : withDelay(80, withTiming(1, { duration: 1800, easing: Easing.out(Easing.cubic) }));
  }, [reduce, t]);
  const N = 90;
  const seeds = useState(() => Array.from({ length: N }, (_, i) => ({ a: (i / N) * Math.PI * 2 + Math.random() * 0.2, s: 0.4 + Math.random() * 0.6, o: Math.random() })))[0];
  const path = useDerivedValue(() => {
    const p = Skia.PathBuilder.Make();
    const cx = W / 2, cy = height / 2, maxR = Math.hypot(W, height) / 2;
    const speed = 1 - t.value; // fast first, then calm
    for (const sd of seeds) {
      const r0 = ((sd.o + t.value * 3 * sd.s) % 1) * maxR;
      const len = 6 + speed * 90 * sd.s;
      p.moveTo(cx + Math.cos(sd.a) * r0, cy + Math.sin(sd.a) * r0);
      p.lineTo(cx + Math.cos(sd.a) * (r0 + len), cy + Math.sin(sd.a) * (r0 + len));
    }
    return p.detach();
  });
  const opacity = useDerivedValue(() => 0.25 + 0.6 * (1 - t.value * 0.7));
  return (
    <Canvas style={{ width: W, height }} pointerEvents="none">
      <Path path={path} style="stroke" strokeWidth={2} strokeCap="round" color={palette.aqua} opacity={opacity} />
    </Canvas>
  );
}
