import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Redirect } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/providers/auth";
import { useTheme } from "@/providers/theme";

export const INTRO_KEY = "purora.introSeen.v1";

/**
 * Entry gate. First launch plays the intro; returning, signed-in users go straight to the app
 * (session restored by Firebase Auth's persisted state) without the full animation.
 */
export default function Gate() {
  const auth = useAuth();
  const { theme } = useTheme();
  const [introSeen, setIntroSeen] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(INTRO_KEY).then((v) => setIntroSeen(v === "1")).catch(() => setIntroSeen(true));
  }, []);
  if (introSeen === null || auth.status === "loading") {
    return <View style={{ flex: 1, backgroundColor: theme.bg, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={theme.accent} /></View>;
  }
  if (!introSeen && auth.status !== "ready") return <Redirect href="/intro" />;
  if (auth.status === "signedOut") return <Redirect href="/sign-in" />;
  if (auth.status === "needsProfile") return <Redirect href="/sign-up?step=profile" />;
  return <Redirect href="/(tabs)" />;
}
