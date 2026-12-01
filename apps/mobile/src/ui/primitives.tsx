import { forwardRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text as RNText, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { Eye, EyeOff, AlertTriangle, PackageOpen } from "lucide-react-native";
import { useTheme } from "@/providers/theme";
import { font, palette, radius, space } from "./tokens";

type Variant = "display" | "title" | "heading" | "body" | "bodyBold" | "caption" | "label" | "price";
const VARIANTS: Record<Variant, TextStyle> = {
  display: { fontFamily: font.display, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  title: { fontFamily: font.display, fontSize: 28, lineHeight: 33, letterSpacing: -0.6 },
  heading: { fontFamily: font.displayMedium, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: font.text, fontSize: 15, lineHeight: 22 },
  bodyBold: { fontFamily: font.textBold, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: font.text, fontSize: 12.5, lineHeight: 17 },
  label: { fontFamily: font.textBold, fontSize: 11, lineHeight: 14, letterSpacing: 1.6, textTransform: "uppercase" },
  price: { fontFamily: font.display, fontSize: 20, lineHeight: 24, fontVariant: ["tabular-nums"] },
};

export function Text({ variant = "body", tone = "text", style, ...p }: TextProps & { variant?: Variant; tone?: "text" | "muted" | "dim" | "accent" | "good" | "warn" | "bad" | "onAccent" }) {
  const { theme } = useTheme();
  const color = { text: theme.text, muted: theme.textMuted, dim: theme.textDim, accent: theme.accent, good: theme.good, warn: theme.warn, bad: theme.bad, onAccent: theme.onAccent }[tone];
  return <RNText {...p} style={[VARIANTS[variant], { color }, style]} />;
}

const APressable = Animated.createAnimatedComponent(Pressable);

/** Pressable with a spring scale and light haptic, used for every tappable surface. */
export function Tap({ style, onPress, haptic = true, children, ...p }: PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean }) {
  const s = useSharedValue(1);
  const a = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <APressable
      {...p}
      onPressIn={(e) => { s.value = withSpring(0.965, { damping: 18, stiffness: 400 }); p.onPressIn?.(e); }}
      onPressOut={(e) => { s.value = withSpring(1, { damping: 14, stiffness: 300 }); p.onPressOut?.(e); }}
      onPress={(e) => { if (haptic) Haptics.selectionAsync().catch(() => undefined); onPress?.(e); }}
      style={[style, a]}
    >
      {children as React.ReactNode}
    </APressable>
  );
}

export function Button({ title, onPress, variant = "primary", loading, disabled, icon, style, small }: { title: string; onPress?: () => void; variant?: "primary" | "secondary" | "ghost" | "signal" | "danger"; loading?: boolean; disabled?: boolean; icon?: React.ReactNode; style?: StyleProp<ViewStyle>; small?: boolean }) {
  const { theme } = useTheme();
  const bg = { primary: theme.text, secondary: theme.surfaceAlt, ghost: "transparent", signal: theme.signal, danger: "transparent" }[variant];
  const fg = { primary: theme.bg, secondary: theme.text, ghost: theme.text, signal: theme.onSignal, danger: theme.bad }[variant];
  return (
    <Tap
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={[{ height: small ? 40 : 54, paddingHorizontal: small ? 16 : 22, borderRadius: radius.pill, backgroundColor: bg, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, opacity: disabled ? 0.45 : 1, overflow: "hidden", borderWidth: variant === "ghost" || variant === "danger" ? 1 : 0, borderColor: variant === "danger" ? theme.bad : theme.line }, style]}
    >
      {variant === "signal" && <LinearGradient colors={[palette.lime, palette.aqua]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />}
      {loading ? <ActivityIndicator color={fg} /> : icon}
      <Text variant="bodyBold" style={{ color: fg, fontSize: small ? 13.5 : 15.5 }}>{title}</Text>
    </Tap>
  );
}

export function Card({ style, children, ...p }: { style?: StyleProp<ViewStyle>; children: React.ReactNode } & React.ComponentProps<typeof View>) {
  const { theme } = useTheme();
  return <View {...p} style={[{ backgroundColor: theme.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: theme.line, padding: space.lg }, style]}>{children}</View>;
}

export const Input = forwardRef<React.ComponentRef<typeof TextInput>, TextInputProps & { label: string; error?: string | null; hint?: string; secure?: boolean }>(function Input({ label, error, hint, secure, style, ...p }, ref) {
  const { theme } = useTheme();
  const [hidden, setHidden] = useState(!!secure);
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="label" tone="dim">{label}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", borderRadius: radius.md, borderWidth: 1.5, borderColor: error ? theme.bad : focus ? theme.accent : theme.line, backgroundColor: theme.surface }}>
        <TextInput
          ref={ref}
          placeholderTextColor={theme.textDim}
          {...p}
          secureTextEntry={hidden}
          onFocus={(e) => { setFocus(true); p.onFocus?.(e); }}
          onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
          accessibilityLabel={label}
          style={[{ flex: 1, minHeight: 52, paddingHorizontal: 16, color: theme.text, fontFamily: font.text, fontSize: 15.5 }, style]}
        />
        {secure && (
          <Pressable onPress={() => setHidden(!hidden)} hitSlop={12} style={{ paddingHorizontal: 14 }} accessibilityRole="button" accessibilityLabel={hidden ? "Show password" : "Hide password"}>
            {hidden ? <Eye size={19} color={theme.textMuted} /> : <EyeOff size={19} color={theme.textMuted} />}
          </Pressable>
        )}
      </View>
      {error ? <Text variant="caption" tone="bad">{error}</Text> : hint ? <Text variant="caption" tone="dim">{hint}</Text> : null}
    </View>
  );
});

export function Badge({ label, tone = "neutral", icon }: { label: string; tone?: "good" | "warn" | "bad" | "info" | "neutral" | "signal"; icon?: React.ReactNode }) {
  const { theme } = useTheme();
  const c = { good: theme.good, warn: theme.warn, bad: theme.bad, info: theme.info, neutral: theme.textMuted, signal: theme.scheme === "dark" ? theme.signal : "#5E7A00" }[tone];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start", borderRadius: radius.pill, borderWidth: 1, borderColor: c + "55", backgroundColor: c + "14", paddingHorizontal: 10, paddingVertical: 4 }}>
      {icon}
      <Text variant="caption" style={{ color: c, fontFamily: font.textBold, fontSize: 11.5 }}>{label}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const { theme } = useTheme();
  return (
    <Tap onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} style={{ paddingHorizontal: 14, height: 36, borderRadius: radius.pill, justifyContent: "center", backgroundColor: active ? theme.text : theme.surface, borderWidth: 1, borderColor: active ? theme.text : theme.line }}>
      <Text variant="caption" style={{ fontFamily: font.textBold, color: active ? theme.bg : theme.text }}>{label}</Text>
    </Tap>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingVertical: 56, paddingHorizontal: 24, gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: theme.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: 6 }}><PackageOpen size={26} color={theme.accent} /></View>
      <Text variant="heading" style={{ textAlign: "center" }}>{title}</Text>
      {body && <Text tone="muted" style={{ textAlign: "center", maxWidth: 300 }}>{body}</Text>}
      {action && <View style={{ marginTop: 12 }}>{action}</View>}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: theme.bad + "55", backgroundColor: theme.bad + "12", alignItems: "flex-start" }} accessibilityRole="alert">
      <AlertTriangle size={18} color={theme.bad} />
      <Text style={{ flex: 1 }}>{message}</Text>
      {onRetry && <Text variant="bodyBold" tone="accent" onPress={onRetry}>Retry</Text>}
    </View>
  );
}

export function Skeleton({ h = 16, w = "100%", r = 8, style }: { h?: number; w?: number | `${number}%`; r?: number; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return <View style={[{ height: h, width: w, borderRadius: r, backgroundColor: theme.surfaceAlt }, style]} />;
}

export function Divider() {
  const { theme } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: theme.line, marginVertical: space.md }} />;
}

export function Row({ children, style, gap = 8 }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}
