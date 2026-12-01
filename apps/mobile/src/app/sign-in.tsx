import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { Link, router } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { signInWithEmailAndPassword } from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { auth } from "@/lib/firebase";
import { Screen } from "@/ui/screen";
import { Button, ErrorBox, Input, Text } from "@/ui/primitives";

export function authMessage(code: string) {
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code)) return "Email or password is incorrect.";
  if (code.includes("too-many-requests")) return "Too many attempts. Please wait a few minutes and try again.";
  if (code.includes("network")) return "You seem to be offline. Check your connection.";
  if (code.includes("email-already-in-use")) return "An account with this email already exists. Sign in instead.";
  if (code.includes("weak-password")) return "Use at least 8 characters for your password.";
  return "Something went wrong. Please try again.";
}

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim() || !password) return setError("Enter your email and password.");
    setBusy(true);
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      await AsyncStorage.setItem("purora.introSeen.v1", "1").catch(() => undefined);
      router.replace("/");
    } catch (e: any) {
      setError(authMessage(e?.code ?? ""));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen ambient="intro">
      <Animated.View entering={FadeInDown.duration(700)} style={{ marginTop: 28, marginBottom: 36 }}>
        <Image source={require("../../assets/brand/purora-tile.png")} style={{ width: 84, height: 83, marginBottom: 28 }} contentFit="contain" accessibilityLabel="PURORA" />
        <Text variant="label" tone="accent">Welcome back</Text>
        <Text variant="display" style={{ marginTop: 10 }}>Clean water,{"\n"}handled.</Text>
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(150).duration(700)} style={{ gap: 18 }}>
        <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
        <Input label="Password" value={password} onChangeText={setPassword} secure autoComplete="password" textContentType="password" onSubmitEditing={submit} returnKeyType="go" />
        <Link href="/forgot-password" style={{ alignSelf: "flex-end" }}><Text variant="caption" tone="accent">Forgot password?</Text></Link>
        {error && <ErrorBox message={error} />}
        <Button title="Sign in" onPress={submit} loading={busy} />
        <View style={{ flexDirection: "row", justifyContent: "center", gap: 6, marginTop: 6 }}>
          <Text tone="muted">New to PURORA?</Text>
          <Link href="/sign-up"><Text variant="bodyBold" tone="accent">Create an account</Text></Link>
        </View>
      </Animated.View>
    </Screen>
  );
}
