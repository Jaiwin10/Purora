"use client";
import { useMemo, useState } from "react";
import { collection, query, where } from "firebase/firestore";
import { CATEGORIES, retailUnitPrice } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { Badge, Button, Card, Drawer, Empty, ErrorNote, Field, inputCls, PageHeader, Spinner, Thumb, cx, useToast } from "@/components/ui";

function Editor({ p, onClose }: { p: any; onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ retail: p.retailPrice / 100, dealer: p.dealerPrice / 100, discount: p.discountPercent, threshold: p.lowStockThreshold, active: p.active, featured: p.featured });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api(`/api/v1/admin/products/${p.id}`, { method: "PATCH", body: { retailPrice: Math.round(f.retail * 100), dealerPrice: Math.round(f.dealer * 100), discountPercent: Number(f.discount), lowStockThreshold: Number(f.threshold), active: f.active, featured: f.featured } });
      toast("good", `${p.name} updated. The app sees the change immediately.`);
      onClose();
    } catch (e: any) { toast("bad", e.message); } finally { setBusy(false); }
  };
  return (
    <Drawer open onClose={onClose} title={p.name}>
      <div className="space-y-6">
        <div className="flex gap-4"><Thumb p={p} size={112} /><div className="text-sm"><p className="text-mist">{p.brand} · {p.sku}</p><p className="mt-2">{p.description}</p></div></div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Retail price (₹)"><input type="number" className={inputCls} value={f.retail} onChange={(e) => setF({ ...f, retail: Number(e.target.value) })} /></Field>
          <Field label="Dealer price (₹)" hint="Must be below retail"><input type="number" className={inputCls} value={f.dealer} onChange={(e) => setF({ ...f, dealer: Number(e.target.value) })} /></Field>
          <Field label="Retail discount (%)"><input type="number" min={0} max={60} className={inputCls} value={f.discount} onChange={(e) => setF({ ...f, discount: Number(e.target.value) })} /></Field>
          <Field label="Low-stock threshold"><input type="number" min={0} className={inputCls} value={f.threshold} onChange={(e) => setF({ ...f, threshold: Number(e.target.value) })} /></Field>
        </div>
        <div className="flex gap-6 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="accent-[#82DED4]" /> Active in catalogue</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} className="accent-[#82DED4]" /> Featured</label>
        </div>
        <p className="text-sm text-mist">Customers will pay <b className="text-porcelain">{formatINR(retailUnitPrice({ ...p, retailPrice: Math.round(f.retail * 100), discountPercent: Number(f.discount) }))}</b>.</p>
        <div>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-[.2em] text-dim">Specifications</h3>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">{Object.entries(p.specs ?? {}).map(([k, v]) => <div key={k}><dt className="text-xs text-dim">{k}</dt><dd>{String(v)}</dd></div>)}</dl>
        </div>
        <Button onClick={save} loading={busy}>Save changes</Button>
      </div>
    </Drawer>
  );
}

export default function Products() {
  const q = useMemo(() => query(collection(db, "products"), where("businessId", "==", BUSINESS_ID)), []);
  const live = useLive<any>(q, []);
  const [cat, setCat] = useState("all");
  const [search, setSearch] = useState("");
  const [edit, setEdit] = useState<any>(null);
  const rows = live.data.filter((p) => (cat === "all" || p.category === cat) && (!search || `${p.name} ${p.sku} ${p.brand}`.toLowerCase().includes(search.toLowerCase()))).sort((a, b) => a.name.localeCompare(b.name));
  const missingImages = live.data.length > 0;

  return (
    <>
      <PageHeader eyebrow="Catalogue" title={`Products · ${live.data.length}`}>
        <input className={cx(inputCls, "w-64")} placeholder="Search name, SKU, brand" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
      </PageHeader>
      <div className="mb-5 flex flex-wrap gap-2">
        {[{ id: "all", name: "All" }, ...CATEGORIES].map((c) => <button key={c.id} onClick={() => setCat(c.id)} className={cx("rounded-full border px-3 py-1.5 text-xs", cat === c.id ? "border-aqua bg-aqua/10 text-aqua" : "border-line text-mist hover:text-porcelain")}>{c.name}</button>)}
      </div>
      {live.loading ? <Spinner /> : live.error ? <ErrorNote error={live.error} /> : rows.length === 0 ? <Empty title="No products match" /> : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {rows.map((p, i) => (
            <Card key={p.id} className="reveal group cursor-pointer overflow-hidden transition hover:border-aqua/40" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }} onClick={() => setEdit(p)}>
              <div className="overflow-hidden"><Thumb p={p} size={400} className="!h-48 !w-full rounded-none transition duration-700 group-hover:scale-105" /></div>
              <div className="p-4">
                <div className="mb-1 flex items-center justify-between gap-2"><p className="text-[11px] uppercase tracking-[.16em] text-dim">{p.brand}</p>{!p.active && <Badge tone="bad">Inactive</Badge>}{p.featured && p.active && <Badge tone="live" icon={false}>Featured</Badge>}</div>
                <p className="truncate font-semibold">{p.name}</p>
                <div className="mt-3 flex items-end justify-between">
                  <div><p className="font-display text-lg font-semibold tabular-nums">{formatINR(retailUnitPrice(p))}</p><p className="text-xs text-mist">Dealer {formatINR(p.dealerPrice)} · min {p.dealerMinQty}</p></div>
                  <Badge tone={p.stock <= p.lowStockThreshold ? (p.stock === 0 ? "bad" : "warn") : "good"}>{p.stock} in stock</Badge>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {missingImages && null}
      {edit && <Editor p={edit} onClose={() => setEdit(null)} />}
    </>
  );
}
