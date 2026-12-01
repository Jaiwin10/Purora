"use client";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { collection, doc, limit, orderBy, query, where } from "firebase/firestore";
import { MapPin, Search } from "lucide-react";
import { nextAdminStatuses, ORDER_STATUS_LABEL, type OrderStatus } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive, useLiveDoc } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago, dateTime, formatINR } from "@/lib/format";
import { Badge, Button, Card, Drawer, Empty, ErrorNote, Field, inputCls, orderTone, PageHeader, Spinner, Thumb, cx, useToast } from "@/components/ui";

const FILTERS: { key: string; label: string; statuses?: OrderStatus[] }[] = [
  { key: "open", label: "To fulfil", statuses: ["CONFIRMED", "PROCESSING", "SHIPPED"] },
  { key: "all", label: "All" },
  { key: "pending", label: "Awaiting payment", statuses: ["PENDING_PAYMENT", "PAYMENT_FAILED"] },
  { key: "done", label: "Delivered", statuses: ["DELIVERED"] },
  { key: "cancelled", label: "Cancelled", statuses: ["CANCELLED"] },
];

function OrderDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: o, loading } = useLiveDoc<any>(doc(db, "orders", id), [id]);
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [tracking, setTracking] = useState("");
  const [note, setNote] = useState("");

  async function move(status: OrderStatus) {
    if (status === "CANCELLED" && !confirm("Cancel this order? Stock will be returned and any online payment refunded.")) return;
    setBusy(status);
    try {
      await api(`/api/v1/admin/orders/${id}`, { method: "PATCH", body: { status, note: note || undefined, trackingNumber: status === "SHIPPED" && tracking ? tracking : undefined } });
      toast("good", `Order moved to “${ORDER_STATUS_LABEL[status]}”. The customer is notified.`);
      setNote("");
    } catch (e: any) {
      toast("bad", e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Drawer open onClose={onClose} title={o ? <span className="flex items-center gap-3">{o.number} <Badge tone={orderTone(o.status)}>{ORDER_STATUS_LABEL[o.status as OrderStatus]}</Badge></span> : "Order"} wide>
      {loading || !o ? <Spinner /> : (
        <div className="space-y-8">
          <section className="grid gap-4 sm:grid-cols-3">
            <div><p className="text-xs text-dim">Customer</p><p className="font-semibold">{o.customer?.name}</p><p className="text-xs text-mist">{o.customer?.businessName ?? o.customer?.email}</p></div>
            <div><p className="text-xs text-dim">Channel</p><p className="font-semibold">{o.channel === "wholesale" ? "Dealer · wholesale" : "Retail"}</p><p className="text-xs text-mist">{dateTime(o.createdAt)}</p></div>
            <div><p className="text-xs text-dim">Payment</p><p className="font-semibold">{o.paymentMethod === "COD" ? "Pay on delivery" : "Razorpay"}</p><p className="text-xs text-mist">{o.paymentStatus.replaceAll("_", " ").toLowerCase()}{o.razorpayPaymentId ? ` · ${o.razorpayPaymentId}` : ""}</p></div>
          </section>

          <section>
            <h3 className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-dim">Items</h3>
            <ul className="divide-y divide-line/50 rounded-xl border border-line/60">
              {o.lines.map((l: any) => (
                <li key={l.productId} className="flex items-center gap-4 p-3">
                  <Thumb p={l} size={48} />
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{l.name}</p><p className="text-xs text-mist">{l.sku} · {formatINR(l.unitPrice)} × {l.quantity}</p></div>
                  <p className="font-semibold tabular-nums">{formatINR(l.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 text-sm">
              <div className="flex justify-between text-mist"><dt>Subtotal</dt><dd className="tabular-nums">{formatINR(o.subtotal)}</dd></div>
              {o.savings > 0 && <div className="flex justify-between text-mist"><dt>Savings included</dt><dd className="tabular-nums">−{formatINR(o.savings)}</dd></div>}
              <div className="flex justify-between text-mist"><dt>Delivery</dt><dd className="tabular-nums">{o.deliveryFee ? formatINR(o.deliveryFee) : "Free"}</dd></div>
              {o.creditApplied > 0 && <div className="flex justify-between text-mist"><dt>Referral credit</dt><dd className="tabular-nums">−{formatINR(o.creditApplied)}</dd></div>}
              <div className="flex justify-between pt-1 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatINR(o.total)}</dd></div>
            </dl>
          </section>

          <section className="grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-dim">Deliver to</h3>
              <p className="text-sm leading-relaxed">{o.address.name} · {o.address.phone}<br />{o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ""}<br />{o.address.city}, {o.address.state} {o.address.pincode}</p>
              {o.address.lat != null && (
                <a className="mt-2 inline-flex items-center gap-1 text-xs text-aqua hover:underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${o.address.lat}&mlon=${o.address.lng}#map=17/${o.address.lat}/${o.address.lng}`}><MapPin className="size-3" /> Open pin in OpenStreetMap</a>
              )}
              {o.trackingNumber && <p className="mt-3 text-sm">Tracking: <span className="font-semibold">{o.trackingNumber}</span></p>}
            </div>
            <div>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[.2em] text-dim">Timeline</h3>
              <ol className="relative space-y-3 border-l border-line pl-4">
                {o.statusHistory.map((h: any, i: number) => (
                  <li key={i} className="text-sm">
                    <span className="absolute -left-[5px] mt-1.5 size-2.5 rounded-full bg-aqua" />
                    <p className="font-medium">{ORDER_STATUS_LABEL[h.status as OrderStatus]}</p>
                    <p className="text-xs text-mist">{dateTime(h.at)} · {String(h.by).split(":")[0]}{h.note ? ` · ${h.note}` : ""}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {nextAdminStatuses(o.status).length > 0 && (
            <section className="rounded-2xl border border-line/70 bg-ink/40 p-5">
              <h3 className="mb-4 font-display font-semibold">Update order</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {nextAdminStatuses(o.status).includes("SHIPPED") && <Field label="Tracking number (optional)"><input className={inputCls} value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="e.g. DTDC1234567" /></Field>}
                <Field label="Note to timeline (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {nextAdminStatuses(o.status).map((s) => (
                  <Button key={s} variant={s === "CANCELLED" ? "danger" : "primary"} loading={busy === s} disabled={!!busy} onClick={() => move(s)}>
                    {s === "CANCELLED" ? "Cancel order" : `Mark ${ORDER_STATUS_LABEL[s].toLowerCase()}`}
                  </Button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </Drawer>
  );
}

function OrdersInner() {
  const params = useSearchParams();
  const router = useRouter();
  const [filter, setFilter] = useState("open");
  const [search, setSearch] = useState("");
  const f = FILTERS.find((x) => x.key === filter)!;
  const q = useMemo(() => {
    const base = [where("businessId", "==", BUSINESS_ID)];
    if (f.statuses) base.push(where("status", "in", f.statuses));
    return query(collection(db, "orders"), ...base, orderBy("createdAt", "desc"), limit(100));
  }, [f]);
  const live = useLive<any>(q, [filter]);
  const rows = live.data.filter((o) => !search || `${o.number} ${o.customer?.name} ${o.customer?.businessName ?? ""} ${o.address?.city}`.toLowerCase().includes(search.toLowerCase()));
  const openId = params.get("id");

  return (
    <>
      <PageHeader eyebrow="Operate" title="Orders">
        <span className="flex items-center gap-2 text-xs text-mist"><span className="live-dot size-2 rounded-full bg-lime" /> Live from Firestore</span>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap rounded-full border border-line p-1">
          {FILTERS.map((x) => <button key={x.key} onClick={() => setFilter(x.key)} className={cx("rounded-full px-3.5 py-1.5 text-xs font-semibold", filter === x.key ? "bg-aqua text-ink" : "text-mist hover:text-porcelain")}>{x.label}</button>)}
        </div>
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
          <input className={cx(inputCls, "pl-9")} placeholder="Order no., customer, city" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search orders" />
        </div>
      </div>
      <Card className="reveal overflow-hidden">
        {live.loading ? <Spinner /> : live.error ? <div className="p-6"><ErrorNote error={live.error} /></div> : rows.length === 0 ? <Empty title="No orders here" body="New orders from the app appear in this list the moment they're placed." /> : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-line/70 text-left text-[11px] uppercase tracking-[.16em] text-dim">
                <tr><th className="px-5 py-3 font-semibold">Order</th><th className="font-semibold">Customer</th><th className="font-semibold">Items</th><th className="font-semibold">Status</th><th className="font-semibold">Payment</th><th className="px-5 text-right font-semibold">Total</th></tr>
              </thead>
              <tbody className="divide-y divide-line/40">
                {rows.map((o) => (
                  <tr key={o.id} onClick={() => router.push(`/orders?id=${o.id}`)} className={cx("cursor-pointer transition hover:bg-white/3", live.fresh.has(o.id) && "row-new")}>
                    <td className="px-5 py-3.5"><p className="font-semibold">{o.number}</p><p className="text-xs text-dim">{ago(o.createdAt)}{o.demo ? " · demo" : ""}</p></td>
                    <td><p>{o.customer?.businessName ?? o.customer?.name}</p><p className="text-xs text-dim">{o.channel === "wholesale" ? "Dealer" : "Retail"} · {o.address?.city}</p></td>
                    <td><div className="flex -space-x-2">{o.lines.slice(0, 3).map((l: any) => <Thumb key={l.productId} p={l} size={30} className="ring-2 ring-graphite" />)}</div></td>
                    <td><Badge tone={orderTone(o.status)}>{ORDER_STATUS_LABEL[o.status as OrderStatus]}</Badge></td>
                    <td className="text-xs text-mist">{o.paymentMethod === "COD" ? "COD" : "Razorpay"} · {o.paymentStatus.replaceAll("_", " ").toLowerCase()}</td>
                    <td className="px-5 text-right font-semibold tabular-nums">{formatINR(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {openId && <OrderDetail id={openId} onClose={() => router.push("/orders")} />}
    </>
  );
}

export default function OrdersPage() {
  return <Suspense fallback={<Spinner />}><OrdersInner /></Suspense>;
}
