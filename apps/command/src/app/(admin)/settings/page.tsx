"use client";
import { useState } from "react";
import { useApi } from "@/lib/hooks";
import { api } from "@/lib/api";
import { Button, Card, ErrorNote, Field, inputCls, PageHeader, Spinner, useToast } from "@/components/ui";

export default function Settings() {
  const toast = useToast();
  const policy = useApi<any>("/api/v1/admin/settings/referral");
  return (
    <>
      <PageHeader eyebrow="System" title="Settings" />
      <Card className="reveal max-w-2xl p-6">
        <h2 className="font-display text-lg font-semibold">Referral programme</h2>
        <p className="mt-1 text-sm text-mist">A referral qualifies when the referred customer's first order is delivered and meets the minimum value. Rewards are store credit, usable for up to 25% of a future order. Set the reward to ₹0 to track referrals without rewarding them.</p>
        {policy.error ? <ErrorNote error={policy.error} /> : !policy.data ? <Spinner /> : <PolicyForm initial={policy.data} onSaved={(m) => toast("good", m)} onError={(m) => toast("bad", m)} />}
      </Card>
    </>
  );
}

function PolicyForm({ initial, onSaved, onError }: { initial: any; onSaved: (m: string) => void; onError: (m: string) => void }) {
  const [f, setF] = useState<any>({ ...initial, reward: initial.referrerRewardPaise / 100, min: initial.minQualifyingOrderPaise / 100 });
  const [busy, setBusy] = useState(false);
  return (
          <div className="mt-6 space-y-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#82DED4]" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Programme enabled</label>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Reward to referrer (₹)"><input type="number" min={0} className={inputCls} value={f.reward} onChange={(e) => setF({ ...f, reward: Number(e.target.value) })} /></Field>
              <Field label="Minimum first order (₹)"><input type="number" min={0} className={inputCls} value={f.min} onChange={(e) => setF({ ...f, min: Number(e.target.value) })} /></Field>
              <Field label="Max rewards per person"><input type="number" min={0} className={inputCls} value={f.maxRewardsPerReferrer} onChange={(e) => setF({ ...f, maxRewardsPerReferrer: Number(e.target.value) })} /></Field>
            </div>
            <Button loading={busy} onClick={async () => {
              setBusy(true);
              try { await api("/api/v1/admin/settings/referral", { method: "PUT", body: { enabled: f.enabled, referrerRewardPaise: Math.round(f.reward * 100), minQualifyingOrderPaise: Math.round(f.min * 100), maxRewardsPerReferrer: f.maxRewardsPerReferrer } }); onSaved("Referral policy saved and logged."); }
              catch (e: any) { onError(e.message); } finally { setBusy(false); }
            }}>Save policy</Button>
          </div>
  );
}
