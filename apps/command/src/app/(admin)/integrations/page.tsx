"use client";
import { useState } from "react";
import { INTEGRATION_STATE_LABEL, type IntegrationState } from "@purora/domain";
import { useApi } from "@/lib/hooks";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { Badge, Button, Card, ErrorNote, PageHeader, Spinner, useToast } from "@/components/ui";

const tone: Record<IntegrationState, "good" | "warn" | "bad" | "info" | "neutral"> = { VERIFIED: "good", SANDBOX: "info", DEMO: "warn", NOT_CONFIGURED: "neutral", FAILED: "bad", NOT_IMPLEMENTED: "neutral" };

const TRACK_B = [
  ["Performance Intelligence (Instagram insights trends)", "Post-level insights are fetched per post; trend dashboards are Track B."],
  ["Business Intelligence AI weekly reports", "Overview metrics are live; AI-written weekly summaries are Track B."],
  ["AquaGuide recommendation assistant", "Catalogue carries sizing data for it; the assistant UI is Track B."],
  ["Granular admin roles (owner, ops, sales, marketing, service)", "Today there is one admin role, enforced server-side."],
  ["Multi-business onboarding", "Every record carries businessId and rules enforce tenant isolation; self-serve onboarding is Track B."],
];

export default function Integrations() {
  const toast = useToast();
  const list = useApi<any[]>("/api/v1/admin/integrations");
  const [busy, setBusy] = useState<string | null>(null);
  const [outbox, setOutbox] = useState(false);
  return (
    <>
      <PageHeader eyebrow="System" title="Integration status">
        <Button variant="ghost" loading={outbox} onClick={async () => {
          setOutbox(true);
          try { const r = await api("/api/v1/admin/outbox/retry", { body: {} }); toast("good", `Re-queued ${r.requeued} failed notification(s); dispatched ${Object.keys(r.results).length}.`); } catch (e: any) { toast("bad", e.message); } finally { setOutbox(false); }
        }}>Retry failed notifications</Button>
      </PageHeader>
      <p className="mb-6 max-w-3xl text-sm text-mist">Each status comes from configuration plus the result of the last <i>real</i> call. “Implemented and verified” only appears after a successful call; a configured service that hasn't been exercised says so.</p>
      {list.loading ? <Spinner /> : list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.data!.map((i) => (
            <Card key={i.name} className="reveal flex flex-col p-5">
              <div className="flex items-start justify-between gap-3"><p className="font-display font-semibold">{i.label}</p><Badge tone={tone[i.state as IntegrationState]}>{INTEGRATION_STATE_LABEL[i.state as IntegrationState]}</Badge></div>
              <p className="mt-1 text-xs text-dim">{i.purpose}</p>
              <p className="mt-3 text-sm text-mist">{i.detail || "—"}</p>
              <p className="mt-2 text-xs text-dim">{i.lastSuccessAt ? `Last success ${dateTime(i.lastSuccessAt)}` : "No successful call recorded"}{i.lastErrorAt ? ` · last error ${dateTime(i.lastErrorAt)}` : ""}</p>
              <div className="mt-auto flex items-center gap-3 pt-4">
                {i.testable && i.state !== "NOT_CONFIGURED" && <Button size="sm" variant="ghost" loading={busy === i.name} onClick={async () => {
                  setBusy(i.name);
                  try { await api(`/api/v1/admin/integrations/${i.name}/test`, { body: {} }); toast("good", `${i.label}: connection OK.`); } catch (e: any) { toast("bad", `${i.label}: ${e.message}`); } finally { setBusy(null); list.reload(); }
                }}>Test connection</Button>}
                <span className="text-xs text-dim">Setup: {i.setup}</span>
              </div>
            </Card>
          ))}
        </div>
      )}
      <h2 className="mb-3 mt-10 font-display text-lg font-semibold">Planned modules (Track B)</h2>
      <Card className="divide-y divide-line/40">
        {TRACK_B.map(([name, note]) => (
          <div key={name} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"><div><p>{name}</p><p className="text-xs text-dim">{note}</p></div><Badge tone="neutral">{INTEGRATION_STATE_LABEL.NOT_IMPLEMENTED}</Badge></div>
        ))}
      </Card>
    </>
  );
}
