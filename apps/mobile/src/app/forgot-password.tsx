import { useState } from "react";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Header, Screen } from "@/ui/screen";
import { Button, Input, Text } from "@/ui/primitives";

export default function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Screen>
      <Header title="Reset password" />
      <Text tone="muted" style={{ marginBottom: 20 }}>We'll email you a link to choose a new password.</Text>
      <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
      <Button style={{ marginTop: 20 }} title={sent ? "Link sent" : "Send reset link"} disabled={!email.includes("@") || sent} loading={busy} onPress={async () => {
        setBusy(true);
        // Always show the same message so the screen can't be used to check which emails have accounts.
        await sendPasswordResetEmail(auth, email.trim()).catch(() => undefined);
        setBusy(false);
        setSent(true);
      }} />
      {sent && <Text tone="good" style={{ marginTop: 16 }}>If an account exists for {email.trim()}, a reset link is on its way.</Text>}
    </Screen>
  );
}
