import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import { themes, type Theme } from "@/ui/tokens";

export type ThemePref = "system" | "light" | "dark";
const KEY = "purora.theme";
const Ctx = createContext<{ theme: Theme; pref: ThemePref; setPref: (p: ThemePref) => void }>({ theme: themes.dark, pref: "system", setPref: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>("system");
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => v && setPrefState(v as ThemePref)).catch(() => undefined);
  }, []);
  const setPref = (p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(KEY, p).catch(() => undefined);
  };
  const theme = useMemo(() => {
    const scheme = pref === "system" ? (system === "light" ? "light" : "dark") : pref;
    return themes[scheme];
  }, [pref, system]);
  return <Ctx.Provider value={{ theme, pref, setPref }}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
