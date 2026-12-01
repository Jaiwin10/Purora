/**
 * PURORA design tokens — "Aurora". A calm neutral base (warm porcelain / charcoal) so the logo's blues
 * stand out, lit by four brand accents: lavender, aqua, apricot and electric lime. Light and dark are
 * designed separately, not inverted.
 */
export const palette = {
  ink: "#111315",
  graphite: "#181B1E",
  porcelain: "#F6F3EC",
  lime: "#D7F36A",
  aqua: "#6FE3D3",
  mineral: "#8FB4FF",
  lavender: "#B9A8FF",
  apricot: "#FFB38A",
  navy: "#081A38",
};

export const themes = {
  light: {
    scheme: "light" as const,
    bg: "#F6F3EC",
    surface: "#FFFFFF",
    surfaceAlt: "#EFEAE0",
    line: "#E3DDD0",
    text: "#141618",
    textMuted: "#5A5F63",
    textDim: "#8C9194",
    accent: "#0E8A7E", // aqua deepened for text contrast on porcelain
    accentSoft: "#DDF3EF",
    onAccent: "#FFFFFF",
    signal: "#D7F36A",
    onSignal: "#111315",
    warm: "#D9683A",
    violet: "#6E56CF",
    good: "#2E8B57",
    warn: "#B7791F",
    bad: "#C2412D",
    info: "#6E56CF",
    imageBg: "#E9E5DC",
    ambient: ["rgba(255,179,138,0.50)", "rgba(185,168,255,0.42)", "rgba(111,227,211,0.36)", "rgba(215,243,106,0.32)"],
    waves: ["rgba(185,168,255,0.14)", "rgba(111,227,211,0.13)"],
  },
  dark: {
    scheme: "dark" as const,
    bg: "#111315",
    surface: "#181B1E",
    surfaceAlt: "#20242A",
    line: "#2A3036",
    text: "#F6F3EC",
    textMuted: "#B4BAB8",
    textDim: "#7D8488",
    accent: "#6FE3D3",
    accentSoft: "#17302D",
    onAccent: "#111315",
    signal: "#D7F36A",
    onSignal: "#111315",
    warm: "#FFB38A",
    violet: "#B9A8FF",
    good: "#7FD99A",
    warn: "#F2C46D",
    bad: "#FF8A7A",
    info: "#B9A8FF",
    imageBg: "#D9D8D2",
    ambient: ["rgba(185,168,255,0.32)", "rgba(111,227,211,0.24)", "rgba(255,179,138,0.22)", "rgba(215,243,106,0.13)"],
    waves: ["rgba(185,168,255,0.08)", "rgba(111,227,211,0.07)"],
  },
};
export type Theme = (typeof themes)[keyof typeof themes];

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };
export const font = {
  display: "Sora_700Bold",
  displayMedium: "Sora_600SemiBold",
  text: "Manrope_500Medium",
  textBold: "Manrope_700Bold",
  textSemi: "Manrope_600SemiBold",
};
export const motion = { fast: 180, base: 320, slow: 620 };
