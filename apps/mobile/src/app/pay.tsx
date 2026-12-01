import { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { WebView } from "react-native-webview";
import { formatINR } from "@purora/domain";
import { api } from "@/lib/api";
import { useProfile } from "@/providers/auth";
import { useCart } from "@/providers/cart";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Button, ErrorBox, Text } from "@/ui/primitives";

/**
 * Razorpay Standard Checkout (checkout.js) inside a WebView. The result is posted back to the app,
 * and the payment is only treated as successful after PURORA's server verifies the signature.
 */
export default function Pay() {
  const { theme } = useTheme();
  const profile = useProfile();
  const cart = useCart();
  const p = useLocalSearchParams<{ orderId: string; number: string; rzpOrderId: string; keyId: string; amount: string }>();
  const [phase, setPhase] = useState<"paying" | "verifying" | "failed" | "dismissed">("paying");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const options = {
    key: p.keyId,
    amount: Number(p.amount),
    currency: "INR",
    order_id: p.rzpOrderId,
    name: "PURORA",
    description: `Order ${p.number}`,
    prefill: { name: profile?.fullName ?? "", email: profile?.email ?? "", contact: profile?.phone ?? "" },
    notes: { purora_order: p.orderId },
    theme: { color: "#0E8A7E" },
  };
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#F4F2EA;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;color:#53605F}</style></head>
<body><p>Opening secure checkout…</p><script src="https://checkout.razorpay.com/v1/checkout.js"></script><script>
var send = function (m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); };
var o = ${JSON.stringify(options)};
o.handler = function (r) { send({ type: 'success', r: r }); };
o.modal = { ondismiss: function () { send({ type: 'dismissed' }); }, confirm_close: true };
try { var rzp = new Razorpay(o); rzp.on('payment.failed', function (r) { send({ type: 'failed', error: (r && r.error && r.error.description) || 'Payment failed' }); }); rzp.open(); }
catch (e) { send({ type: 'failed', error: 'Could not load Razorpay: ' + e.message }); }
</script></body></html>`;

  async function onMessage(raw: string) {
    let m: any;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.type === "dismissed") return setPhase("dismissed");
    if (m.type === "failed") { setError(m.error); return setPhase("failed"); }
    if (m.type === "success") {
      setPhase("verifying");
      try {
        await api("/api/v1/payments/verify", { body: { orderId: p.orderId, razorpay_order_id: m.r.razorpay_order_id, razorpay_payment_id: m.r.razorpay_payment_id, razorpay_signature: m.r.razorpay_signature } });
        cart.clear();
        router.replace({ pathname: "/order-success", params: { id: p.orderId, number: p.number } });
      } catch (e: any) {
        setError(e.message);
        setPhase("failed");
      }
    }
  }

  if (phase === "paying")
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <WebView key={attempt} originWhitelist={["*"]} source={{ html, baseUrl: "https://checkout.razorpay.com" }} onMessage={(e) => onMessage(e.nativeEvent.data)} javaScriptEnabled domStorageEnabled setSupportMultipleWindows={false} style={{ flex: 1 }} />
      </View>
    );

  return (
    <Screen>
      <Header title={`Order ${p.number}`} back={false} />
      {phase === "verifying" ? (
        <View style={{ alignItems: "center", gap: 14, paddingVertical: 60 }}><ActivityIndicator color={theme.accent} size="large" /><Text>Verifying your payment with PURORA…</Text></View>
      ) : (
        <View style={{ gap: 16 }}>
          <Text variant="title">{phase === "dismissed" ? "Payment not completed" : "Payment didn't go through"}</Text>
          <Text tone="muted">Your order is reserved for 30 minutes. You can try again now, or pay later from your orders. Amount: {formatINR(Number(p.amount))}.</Text>
          {error && <ErrorBox message={error} />}
          <Button title="Try again" onPress={() => { setError(null); setAttempt((a) => a + 1); setPhase("paying"); }} />
          <Button variant="ghost" title="View my order" onPress={() => router.replace({ pathname: "/orders/[id]", params: { id: p.orderId } })} />
        </View>
      )}
    </Screen>
  );
}
