import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { CinematicIntro } from "@/ui/intro";
import { useAuth } from "@/providers/auth";
import { INTRO_KEY } from "./index";

export default function IntroScreen() {
  const { status } = useAuth();
  const done = () => {
    AsyncStorage.setItem(INTRO_KEY, "1").catch(() => undefined);
    router.replace(status === "ready" ? "/(tabs)" : "/sign-in");
  };
  return (
    <View style={{ flex: 1, backgroundColor: "#101719" }}>
      <StatusBar style="light" />
      <CinematicIntro onDone={done} />
    </View>
  );
}
