"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { ArrowUpRight, Info } from "lucide-react";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useApi, useLive } from "@/lib/hooks";
import { ago, formatINR } from "@/lib/format";
import { Badge, Card, Empty, ErrorNote, PageHeader, Spinner, Stat, cx, orderTone } from "@/components/ui";
import { RankBars, RevenueColumns } from "@/components/charts";

const RANGES = [7, 30, 90];

export default function Overview() {
  const [days, setDays] = useState(30);
  const m = useApi<any>(`/api/v1/admin/metrics?days=${days}`);
  const recentQ = useMemo(() => query(collection(db, "orders"), where("businessId", "==", BUSINESS_ID), orderBy("createdAt", "desc"), limit(8)), []);
  const recent = useLive<any>(recentQ, []);
  const demoCount = recent.data.filter((o) => o.demo).length;

  return (
    <>
      <PageHeader eyebrow="Overview" title="State of the business">
        <div className="flex rounded-full border border-line p-1" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button key={r} onClick={() => setDays(r)} className={cx("rounded-full px-3.5 py-1.5 text-xs font-semibold transition", days === r ? "bg-aqua text-ink" : "text-mist hover:text-porcelain")}>{r} days</button>
          ))}
        </div>
      </PageHeader>

      {m.error && <ErrorNote error={m.error} onRetry={m.reload} />}
      {m.loading && !m.data ? <Spinner label="Computing metrics" /> : m.data && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Stat label="Revenue" value={formatINR(m.data.revenue)} sub={`${m.data.orders} counted orders`} tone="lime" />
            <Stat label="Avg order value" value={formatINR(m.data.aov)} sub={`${m.data.customers} buyers · ${m.data.repeatCustomers} repeat`} />
            <Stat label="Dealer revenue" value={formatINR(m.data.dealerRevenue)} sub={m.data.revenue ? `${Math.round((m.data.dealerRevenue / m.data.revenue) * 100)}% of revenue` : "—"} />
            <Stat label="Needs attention" value={m.data.pendingDealers + m.data.openService + m.data.lowStock.length} sub={`${m.data.pendingDealers} dealer approvals · ${m.data.openService} open jobs · ${m.data.lowStock.length} low stock`} tone="warn" />
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
            <Card className="reveal p-6">
              <div className="mb-6 flex items-baseline justify-between">
                <h2 className="font-display text-lg font-semibold">Revenue by day</h2>
                <span className="text-xs text-dim">IST · last {days} days</span>
              </div>
              <RevenueColumns series={m.data.series} />
            </Card>
            <Card className="reveal p-6">
              <h2 className="mb-6 font-display text-lg font-semibold">Top products by revenue</h2>
              {m.data.topProducts.length ? <RankBars rows={m.data.topProducts.slice(0, 6).map((p: any) => ({ label: p.name, value: p.revenue, sub: `${p.units} units` }))} /> : <Empty title="No sales in this range" />}
            </Card>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
            <Card className="reveal overflow-hidden">
              <div className="flex items-center justify-between px-6 pt-6">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><span className="live-dot size-2 rounded-full bg-lime" /> Live orders</h2>
                <Link href="/orders" className="flex items-center gap-1 text-xs text-aqua hover:underline">All orders <ArrowUpRight className="size-3" /></Link>
              </div>
              {recent.loading ? <Spinner /> : recent.error ? <div className="p-6"><ErrorNote error={recent.error} /></div> : recent.data.length === 0 ? <Empty title="No orders yet" body="Orders placed in the app appear here instantly." /> : (
                <ul className="mt-4 divide-y divide-line/50">
                  {recent.data.map((o) => (
                    <li key={o.id} className={cx("flex items-center gap-4 px-6 py-3.5", recent.fresh.has(o.id) && "row-new")}>
                      <div className="min-w-0 flex-1">
                        <Link href={`/orders?id=${o.id}`} className="font-semibold hover:text-aqua">{o.number}</Link>
                        <p className="truncate text-xs text-mist">{o.customer?.businessName ?? o.customer?.name} · {o.itemCount} item{o.itemCount === 1 ? "" : "s"} · {o.channel === "wholesale" ? "Wholesale" : "Retail"}{o.demo ? " · demo" : ""}</p>
                      </div>
                      <Badge tone={orderTone(o.status)}>{ORDER_STATUS_LABEL[o.status as OrderStatus]}</Badge>
                      <span className="w-24 text-right font-semibold tabular-nums">{formatINR(o.total)}</span>
                      <span className="hidden w-20 text-right text-xs text-dim sm:block">{ago(o.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card className="reveal p-6">
              <h2 className="mb-4 font-display text-lg font-semibold">Low stock</h2>
              {m.data.lowStock.length === 0 ? <p className="text-sm text-mist">Every active product is above its threshold.</p> : (
                <ul className="space-y-2.5 text-sm">
                  {m.data.lowStock.slice(0, 8).map((p: any) => (
                    <li key={p.id} className="flex items-center justify-between gap-3">
                      <Link href={`/inventory?id=${p.id}`} className="truncate hover:text-aqua">{p.name}</Link>
                      <Badge tone={p.stock === 0 ? "bad" : "warn"}>{p.stock} / {p.threshold}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <details className="mt-6 rounded-2xl border border-line/60 p-5 text-sm text-mist">
            <summary className="flex cursor-pointer items-center gap-2 text-porcelain"><Info className="size-4 text-aqua" /> How these numbers are calculated</summary>
            <dl className="mt-4 grid gap-3 md:grid-cols-2">
              {Object.entries(m.data.definitions as Record<string, string>).map(([k, v]) => <div key={k}><dt className="font-semibold capitalize text-porcelain">{k.replace(/([A-Z])/g, " $1")}</dt><dd>{v}</dd></div>)}
            </dl>
            {demoCount > 0 && <p className="mt-4 text-warn">Includes seeded demo orders (flagged “demo”). They are sample records, not real sales.</p>}
          </details>
        </>
      )}
    </>
  );
}
