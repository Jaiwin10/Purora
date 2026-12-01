"use client";
import { useMemo, useState } from "react";
import { collection, query, where } from "firebase/firestore";
import { DEALER_TIERS, type DealerStatus } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago, dateTime } from "@/lib/format";
import { Badge, Button, Card, Empty, ErrorNote, inputCls, PageHeader, Spinner, cx, useToast } from "@/components/ui";

const tone = (s: DealerStatus) => (s === "APPROVED" ? "good" : s === "PENDING_APPROVAL" ? "warn" : "bad") as "good" | "warn" | "bad";
const label: Record<DealerStatus, string> = { PENDING_APPROVAL: "Awaiting approval", APPROVED: "Approved", REJECTED: "Rejected", SUSPENDED: "Suspended" };

function DealerRow({ d }: { d: any }) {
  const toast = useToast();
  const [tier, setTier] = useState(d.dealer?.tier ?? "STANDARD");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const s = d.dealer?.status as DealerStatus;
  async function decide(status: DealerStatus) {
    if ((status === "REJECTED" || status === "SUSPENDED") && !reason.trim()) return toast("bad", "Add a short reason — the dealer receives it by email.");
    setBusy(status);
    try {
      await api(`/api/v1/admin/dealers/${d.id}`, { body: { status, tier, reason: reason || undefined } });
      toast("good", `${d.dealer?.businessName}: ${label[status].toLowerCase()}.`);
    } catch (e: any) { toast("bad", e.message); } finally { setBusy(null); }
  }
  return (
    <Card className="reveal p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3"><p className="font-display text-lg font-semibold">{d.dealer?.businessName}</p><Badge tone={tone(s)}>{label[s]}</Badge></div>
          <p className="mt-1 text-sm text-mist">{d.fullName} · {d.email} · {d.phone ?? "no phone"}</p>
          <p className="mt-1 text-xs text-dim">{d.dealer?.city} · GSTIN {d.dealer?.gstin || "not provided"} · applied {ago(d.dealer?.appliedAt ?? d.createdAt)}{d.dealer?.decidedAt ? ` · decided ${dateTime(d.dealer.decidedAt)}` : ""}</p>
          {d.dealer?.reason && <p className="mt-2 text-xs text-mist">Reason: {d.dealer.reason}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Pricing tier" className={cx(inputCls, "w-auto py-2")} value={tier} onChange={(e) => setTier(e.target.value)}>{DEALER_TIERS.map((t) => <option key={t}>{t}</option>)}</select>
          {s !== "APPROVED" && <Button size="sm" loading={busy === "APPROVED"} onClick={() => decide("APPROVED")}>{s === "PENDING_APPROVAL" ? "Approve" : "Reactivate"}</Button>}
          {s === "APPROVED" && tier !== d.dealer?.tier && <Button size="sm" loading={busy === "APPROVED"} onClick={() => decide("APPROVED")}>Save tier</Button>}
          {s === "PENDING_APPROVAL" && <Button size="sm" variant="danger" loading={busy === "REJECTED"} onClick={() => decide("REJECTED")}>Reject</Button>}
          {s === "APPROVED" && <Button size="sm" variant="danger" loading={busy === "SUSPENDED"} onClick={() => decide("SUSPENDED")}>Suspend</Button>}
        </div>
      </div>
      {s !== "REJECTED" && <input className={cx(inputCls, "mt-4")} placeholder="Reason (required to reject or suspend)" value={reason} onChange={(e) => setReason(e.target.value)} />}
    </Card>
  );
}

export default function Dealers() {
  const q = useMemo(() => query(collection(db, "users"), where("businessId", "==", BUSINESS_ID), where("role", "==", "dealer")), []);
  const live = useLive<any>(q, []);
  const [tab, setTab] = useState<"pending" | "all">("pending");
  const rows = live.data.filter((d) => tab === "all" || d.dealer?.status === "PENDING_APPROVAL");
  const pending = live.data.filter((d) => d.dealer?.status === "PENDING_APPROVAL").length;
  return (
    <>
      <PageHeader eyebrow="Operate" title="Dealers">
        <div className="flex rounded-full border border-line p-1">
          <button onClick={() => setTab("pending")} className={cx("rounded-full px-3.5 py-1.5 text-xs font-semibold", tab === "pending" ? "bg-aqua text-ink" : "text-mist")}>Applications ({pending})</button>
          <button onClick={() => setTab("all")} className={cx("rounded-full px-3.5 py-1.5 text-xs font-semibold", tab === "all" ? "bg-aqua text-ink" : "text-mist")}>All dealers ({live.data.length})</button>
        </div>
      </PageHeader>
      <p className="mb-5 max-w-2xl text-sm text-mist">Dealers sign up in the app and start as <b>Awaiting approval</b>. They can't see wholesale ordering until you approve them. Tiers add an extra discount on dealer prices: Standard 0%, Silver 2%, Gold 4% — plus volume breaks of 3% at 20 units and 5% at 50 units per line.</p>
      {live.loading ? <Spinner /> : live.error ? <ErrorNote error={live.error} /> : rows.length === 0 ? <Empty title={tab === "pending" ? "No applications waiting" : "No dealers yet"} body="New dealer sign-ups appear here in real time." /> : <div className="space-y-4">{rows.map((d) => <DealerRow key={d.id} d={d} />)}</div>}
    </>
  );
}
