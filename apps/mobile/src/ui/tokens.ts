/** PURORA design tokens. Light ("Porcelain") and dark ("Midnight") are designed separately, not inverted. */
export const palette = {
  ink: "#101719",
  graphite: "#171F21",
  porcelain: "#F4F2EA",
  lime: "#D7F36A",
  aqua: "#82DED4",
  mineral: "#86AFFF",
  lavender: "#C3B8EE",
  navy: "#081A38",
};

export const themes = {
  light: {
    scheme: "light" as const,
    bg: "#F4F2EA",
    surface: "#FFFFFF",
    surfaceAlt: "#ECE9DF",
    line: "#DDD8CB",
    text: "#101719",
    textMuted: "#53605F",
    textDim: "#87918F",
    accent: "#0E8A7E", // aqua darkened for contrast on porcelain
    accentSoft: "#D3F1EC",
    onAccent: "#FFFFFF",
    signal: "#D7F36A",
    onSignal: "#101719",
    good: "#2E8B57",
    warn: "#B7791F",
    bad: "#C2412D",
    info: "#3F6FD8",
    imageBg: "#E3E1DA",
    ambient: ["rgba(130,222,212,0.35)", "rgba(134,175,255,0.22)", "rgba(215,243,106,0.18)"],
  },
  dark: {
    scheme: "dark" as const,
    bg: "#101719",
    surface: "#171F21",
    surfaceAlt: "#1E2729",
    line: "#263236",
    text: "#F4F2EA",
    textMuted: "#A9B8B6",
    textDim: "#6F8180",
    accent: "#82DED4",
    accentSoft: "#163B39",
    onAccent: "#101719",
    signal: "#D7F36A",
    onSignal: "#101719",
    good: "#7FD99A",
    warn: "#F2C46D",
    bad: "#FF8A7A",
    info: "#86AFFF",
    imageBg: "#D9D8D2",
    ambient: ["rgba(31,111,115,0.55)", "rgba(42,76,138,0.45)", "rgba(61,107,92,0.35)"],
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
