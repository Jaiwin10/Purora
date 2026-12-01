"use client";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago } from "@/lib/format";
import { Badge, Button, Card, Empty, ErrorNote, Field, inputCls, PageHeader, Spinner, Thumb, cx, useToast } from "@/components/ui";

const REASONS = [
  { v: "RESTOCK", l: "Restock received" },
  { v: "RETURNED", l: "Customer return" },
  { v: "DAMAGED", l: "Damaged / write-off" },
  { v: "CORRECTION", l: "Count correction" },
];

function InventoryInner() {
  const toast = useToast();
  const pre = useSearchParams().get("id");
  const products = useLive<any>(useMemo(() => query(collection(db, "products"), where("businessId", "==", BUSINESS_ID)), []), []);
  const moves = useLive<any>(useMemo(() => query(collection(db, "inventoryMovements"), where("businessId", "==", BUSINESS_ID), orderBy("createdAt", "desc"), limit(40)), []), []);
  const [onlyLow, setOnlyLow] = useState(!pre);
  const [sel, setSel] = useState<string | null>(pre);
  const [delta, setDelta] = useState(10);
  const [reason, setReason] = useState("RESTOCK");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = products.data.filter((p) => !onlyLow || p.stock <= p.lowStockThreshold).sort((a, b) => a.stock / Math.max(1, a.lowStockThreshold) - b.stock / Math.max(1, b.lowStockThreshold));
  const current = products.data.find((p) => p.id === sel);

  async function adjust() {
    if (!current) return;
    const signed = reason === "DAMAGED" ? -Math.abs(delta) : reason === "CORRECTION" ? delta : Math.abs(delta);
    setBusy(true);
    try {
      const r = await api(`/api/v1/admin/inventory/${current.id}`, { body: { delta: signed, reason, note: note || undefined } });
      toast("good", `${current.name}: stock is now ${r.stock}.`);
      setNote("");
    } catch (e: any) { toast("bad", e.message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Inventory">
        <label className="flex items-center gap-2 text-sm text-mist"><input type="checkbox" checked={onlyLow} onChange={(e) => setOnlyLow(e.target.checked)} className="accent-[#82DED4]" /> Only at or below threshold</label>
      </PageHeader>
      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <Card className="reveal overflow-hidden">
          {products.loading ? <Spinner /> : products.error ? <div className="p-6"><ErrorNote error={products.error} /></div> : rows.length === 0 ? <Empty title="Nothing is low on stock" body="Untick the filter to see every product." /> : (
            <ul className="scrollbar-thin max-h-[70vh] divide-y divide-line/40 overflow-y-auto">
              {rows.map((p) => (
                <li key={p.id}>
                  <button onClick={() => setSel(p.id)} className={cx("flex w-full items-center gap-4 px-5 py-3 text-left transition hover:bg-white/3", sel === p.id && "bg-aqua/8")}>
                    <Thumb p={p} size={40} />
                    <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name}</p><p className="text-xs text-dim">{p.sku}</p></div>
                    <div className="w-36"><div className="h-1.5 rounded-full bg-line/50"><div className={cx("h-1.5 rounded-full", p.stock <= p.lowStockThreshold ? "bg-warn" : "bg-aqua")} style={{ width: `${Math.min(100, (p.stock / Math.max(1, p.lowStockThreshold * 4)) * 100)}%` }} /></div></div>
                    <Badge tone={p.stock === 0 ? "bad" : p.stock <= p.lowStockThreshold ? "warn" : "good"}>{p.stock} / {p.lowStockThreshold}</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-6">
          <Card className="reveal p-6">
            <h2 className="mb-4 font-display text-lg font-semibold">Adjust stock</h2>
            {!current ? <p className="text-sm text-mist">Choose a product on the left.</p> : (
              <div className="space-y-4">
                <div className="flex items-center gap-3"><Thumb p={current} size={48} /><div><p className="font-semibold">{current.name}</p><p className="text-xs text-mist">Currently {current.stock} · threshold {current.lowStockThreshold}</p></div></div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Reason"><select className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</select></Field>
                  <Field label={reason === "CORRECTION" ? "Change (+/−)" : "Units"}><input type="number" className={inputCls} value={delta} onChange={(e) => setDelta(Number(e.target.value))} /></Field>
                </div>
                <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. PO-2291 from supplier" /></Field>
                <Button onClick={adjust} loading={busy} disabled={!delta}>Record movement</Button>
              </div>
            )}
          </Card>
          <Card className="reveal p-6">
            <h2 className="mb-4 font-display text-lg font-semibold">Recent movements</h2>
            {moves.loading ? <Spinner /> : moves.data.length === 0 ? <p className="text-sm text-mist">No movements yet.</p> : (
              <ul className="scrollbar-thin max-h-80 space-y-2.5 overflow-y-auto text-sm">
                {moves.data.map((m) => (
                  <li key={m.id} className={cx("flex items-center justify-between gap-3", moves.fresh.has(m.id) && "row-new rounded-lg")}>
                    <div className="min-w-0"><p className="truncate">{m.productName}</p><p className="text-xs text-dim">{m.reason.replaceAll("_", " ").toLowerCase()} · {ago(m.createdAt)}</p></div>
                    <span className={cx("font-semibold tabular-nums", m.delta > 0 ? "text-good" : "text-warn")}>{m.delta > 0 ? "+" : ""}{m.delta}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

export default function InventoryPage() {
  return <Suspense fallback={<Spinner />}><InventoryInner /></Suspense>;
}
