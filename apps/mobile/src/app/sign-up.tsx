import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { createUserWithEmailAndPassword } from "firebase/auth";
import { Check, Store, User } from "lucide-react-native";
import { auth } from "@/lib/firebase";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Button, ErrorBox, Input, Tap, Text } from "@/ui/primitives";
import { authMessage } from "./sign-in";

type Role = "customer" | "dealer";

export default function SignUp() {
  const { theme } = useTheme();
  const { status, user, signOut } = useAuth();
  const params = useLocalSearchParams<{ step?: string; ref?: string }>();
  const profileOnly = params.step === "profile" && status === "needsProfile";
  const [role, setRole] = useState<Role>("customer");
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "", confirm: "", businessName: "", gstin: "", city: "", referral: params.ref ?? "" });
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  function validate() {
    const e: Record<string, string> = {};
    if (f.fullName.trim().length < 2) e.fullName = "Enter your full name.";
    if (!profileOnly) {
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = "Enter a valid email.";
      if (f.password.length < 8) e.password = "Use at least 8 characters.";
      if (f.confirm !== f.password) e.confirm = "Passwords don't match.";
    }
    if (f.phone && !/^\+?[0-9]{10,13}$/.test(f.phone.replace(/\s/g, ""))) e.phone = "Enter a 10-digit mobile number.";
    if (role === "dealer") {
      if (f.businessName.trim().length < 2) e.businessName = "Enter your business name.";
      if (f.city.trim().length < 2) e.city = "Enter your city.";
      if (f.gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(f.gstin.trim().toUpperCase())) e.gstin = "GSTIN is 15 characters, e.g. 32ABCDE1234F1Z5.";
      if (!f.phone) e.phone = "Dealers need a contact number.";
    }
    if (!terms) e.terms = "Please accept the terms to continue.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit() {
    if (!validate()) return;
    setBusy(true);
    setError(null);
    try {
      if (!profileOnly) await createUserWithEmailAndPassword(auth, f.email.trim(), f.password);
      await api("/api/v1/auth/register", {
        body: {
          fullName: f.fullName.trim(),
          phone: f.phone ? f.phone.replace(/\s/g, "") : undefined,
          role,
          acceptedTerms: true,
          referralCode: role === "customer" && f.referral.trim() ? f.referral.trim() : undefined,
          business: role === "dealer" ? { businessName: f.businessName.trim(), gstin: f.gstin.trim().toUpperCase(), city: f.city.trim() } : undefined,
        },
      });
      await auth.currentUser?.getIdToken(true); // pick up the role claim set by the server
      router.replace("/");
    } catch (e: any) {
      setError(e?.code?.startsWith?.("auth/") ? authMessage(e.code) : e?.message ?? "Couldn't create your account.");
    } finally {
      setBusy(false);
    }
  }

  const RoleCard = ({ value, title, body, Icon }: { value: Role; title: string; body: string; Icon: typeof User }) => {
    const active = role === value;
    return (
      <Tap onPress={() => setRole(value)} accessibilityRole="radio" accessibilityState={{ checked: active }} style={{ flex: 1, padding: 16, borderRadius: 20, borderWidth: 1.5, borderColor: active ? theme.accent : theme.line, backgroundColor: active ? theme.accentSoft : theme.surface, gap: 8 }}>
        <Icon size={22} color={active ? theme.accent : theme.textMuted} />
        <Text variant="bodyBold">{title}</Text>
        <Text variant="caption" tone="muted">{body}</Text>
      </Tap>
    );
  };

  return (
    <Screen>
      <Header title={profileOnly ? "Finish your account" : "Create your account"} subtitle={profileOnly ? user?.email ?? undefined : "Takes about a minute"} back={!profileOnly} right={profileOnly ? <Text variant="caption" tone="accent" onPress={() => signOut()}>Sign out</Text> : undefined} />
      <Animated.View entering={FadeInDown.duration(500)} style={{ flexDirection: "row", gap: 12, marginBottom: 24 }}>
        <RoleCard value="customer" title="I'm a customer" body="Buy for my home, book service and track my purifier." Icon={User} />
        <RoleCard value="dealer" title="I'm a dealer" body="Order in bulk at wholesale prices after approval." Icon={Store} />
      </Animated.View>
      <View style={{ gap: 16 }}>
        <Input label="Full name" value={f.fullName} onChangeText={set("fullName")} autoComplete="name" error={errors.fullName} />
        {!profileOnly && <Input label="Email" value={f.email} onChangeText={set("email")} keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={errors.email} />}
        <Input label={role === "dealer" ? "Mobile number" : "Mobile number (optional)"} value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" autoComplete="tel" hint="Used for order and service SMS." error={errors.phone} />
        {role === "dealer" && (
          <Animated.View entering={FadeInRight.duration(400)} style={{ gap: 16 }}>
            <Input label="Business name" value={f.businessName} onChangeText={set("businessName")} error={errors.businessName} />
            <Input label="City" value={f.city} onChangeText={set("city")} error={errors.city} />
            <Input label="GSTIN (optional)" value={f.gstin} onChangeText={set("gstin")} autoCapitalize="characters" error={errors.gstin} hint="Speeds up approval." />
          </Animated.View>
        )}
        {!profileOnly && (
          <>
            <Input label="Password" value={f.password} onChangeText={set("password")} secure autoComplete="new-password" error={errors.password} hint="At least 8 characters." />
            <Input label="Confirm password" value={f.confirm} onChangeText={set("confirm")} secure autoComplete="new-password" error={errors.confirm} />
          </>
        )}
        {role === "customer" && <Input label="Referral code (optional)" value={f.referral} onChangeText={set("referral")} autoCapitalize="characters" placeholder="PUR-XXXXXX" />}
        <Pressable onPress={() => setTerms(!terms)} accessibilityRole="checkbox" accessibilityState={{ checked: terms }} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: errors.terms ? theme.bad : terms ? theme.accent : theme.line, backgroundColor: terms ? theme.accent : "transparent", alignItems: "center", justifyContent: "center" }}>{terms && <Check size={16} color={theme.onAccent} />}</View>
          <Text style={{ flex: 1 }} tone="muted">I agree to PURORA's Terms of Service and Privacy Policy.</Text>
        </Pressable>
        {errors.terms && <Text variant="caption" tone="bad">{errors.terms}</Text>}
        {role === "dealer" && <Text variant="caption" tone="muted">Dealer accounts are reviewed by the PURORA team. You'll get a notification as soon as you're approved.</Text>}
        {error && <ErrorBox message={error} />}
        <Button title={role === "dealer" ? "Apply as a dealer" : "Create account"} onPress={submit} loading={busy} />
      </View>
    </Screen>
  );
}
