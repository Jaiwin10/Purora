import { useMemo, useState } from "react";
import { Share, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { Copy, Share2 } from "lucide-react-native";
import { formatINR } from "@purora/domain";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";
import { ago } from "@/lib/format";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { useProfile } from "@/providers/auth";
import { useTheme } from "@/providers/theme";
import { Header, Screen } from "@/ui/screen";
import { Badge, Button, Card, Row, Text } from "@/ui/primitives";

export default function Referral() {
  const { theme } = useTheme();
  const p = useProfile();
  const [copied, setCopied] = useState(false);
  const policy = useLiveDoc<any>(doc(db, "settings", "referral"), []);
  const refs = useLive<any>(useMemo(() => (p ? query(collection(db, "referrals"), where("referrerUid", "==", p.uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(50)) : null), [p?.uid]), [p?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  const ledger = useLive<any>(useMemo(() => (p ? query(collection(db, "referralLedger"), where("userId", "==", p.uid), where("businessId", "==", config.businessId), orderBy("createdAt", "desc"), limit(50)) : null), [p?.uid]), [p?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!p) return null;
  const pol = policy.data;
  const link = `purora://sign-up?ref=${p.referralCode}`;
  const message = `I use PURORA for my water purifier and service. Join with my code ${p.referralCode}: ${link}`;

  return (
    <Screen>
      <Header title="Invite friends" />
      <Card style={{ backgroundColor: theme.text, gap: 14, alignItems: "center", paddingVertical: 28 }}>
        <Text variant="label" style={{ color: theme.signal }}>Your referral code</Text>
        <Text variant="display" style={{ color: theme.bg, letterSpacing: 2 }} selectable>{p.referralCode}</Text>
        <Row>
          <Button small variant="signal" title={copied ? "Copied" : "Copy"} icon={<Copy size={15} color={theme.onSignal} />} onPress={async () => { await Clipboard.setStringAsync(p.referralCode); setCopied(true); }} />
          <Button small variant="secondary" title="Share" icon={<Share2 size={15} color={theme.text} />} onPress={() => Share.share({ message })} />
        </Row>
      </Card>

      <Card style={{ marginTop: 16, gap: 8 }}>
        <Text variant="bodyBold">How it works</Text>
        {!pol ? <Text tone="muted">Loading the current policy…</Text> : !pol.enabled ? <Text tone="muted">The referral programme is paused right now.</Text> : (
          <>
            <Text tone="muted">1. A friend signs up with your code.</Text>
            <Text tone="muted">2. Their first order of {formatINR(pol.minQualifyingOrderPaise)} or more is delivered.</Text>
            <Text tone="muted">3. {pol.referrerRewardPaise > 0 ? `You get ${formatINR(pol.referrerRewardPaise)} store credit, usable for up to 25% of an order (max ${pol.maxRewardsPerReferrer} rewards).` : "The referral is recorded — no reward is configured at the moment."}</Text>
          </>
        )}
      </Card>

      <Row style={{ marginTop: 16 }} gap={12}>
        <Card style={{ flex: 1 }}><Text variant="caption" tone="muted">Available credit</Text><Text variant="price">{formatINR(p.referralCredit ?? 0)}</Text></Card>
        <Card style={{ flex: 1 }}><Text variant="caption" tone="muted">People referred</Text><Text variant="price">{p.referralCount ?? 0}</Text></Card>
      </Row>

      <Text variant="heading" style={{ marginTop: 24, marginBottom: 10 }}>Your referrals</Text>
      {refs.data.length === 0 ? <Text tone="muted">No one has joined with your code yet.</Text> : (
        <View style={{ gap: 8 }}>{refs.data.map((r) => (
          <Card key={r.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View><Text variant="bodyBold">Friend joined</Text><Text variant="caption" tone="dim">{ago(r.createdAt)}</Text></View>
            <Badge label={r.status === "PENDING" ? "Waiting for first delivery" : r.status === "REWARDED" ? `Rewarded ${formatINR(r.reward)}` : r.status.toLowerCase()} tone={r.status === "PENDING" ? "warn" : "good"} />
          </Card>
        ))}</View>
      )}

      <Text variant="heading" style={{ marginTop: 24, marginBottom: 10 }}>Credit history</Text>
      {ledger.data.length === 0 ? <Text tone="muted">No credit activity yet.</Text> : (
        <View style={{ gap: 8 }}>{ledger.data.map((l) => (
          <Row key={l.id} style={{ justifyContent: "space-between" }}>
            <Text>{l.type === "EARNED" ? "Referral reward" : l.type === "REDEEMED" ? "Used on an order" : "Restored (order cancelled)"}<Text variant="caption" tone="dim">  {ago(l.createdAt)}</Text></Text>
            <Text variant="bodyBold" tone={l.amount > 0 ? "good" : "text"}>{l.amount > 0 ? "+" : "−"}{formatINR(Math.abs(l.amount))}</Text>
          </Row>
        ))}</View>
      )}
    </Screen>
  );
}
