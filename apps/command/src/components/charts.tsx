"use client";
import { useState } from "react";
import { formatINR } from "@/lib/format";

/** Single-series daily revenue columns with a per-bar hover tooltip and a table fallback. */
export function RevenueColumns({ series }: { series: { day: string; revenue: number; orders: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(1, ...series.map((s) => s.revenue));
  const W = 100 / series.length;
  const ticks = [0, 0.5, 1].map((t) => t * max);
  if (table)
    return (
      <div>
        <button className="mb-3 text-xs text-aqua underline-offset-4 hover:underline" onClick={() => setTable(false)}>Show chart</button>
        <div className="scrollbar-thin max-h-64 overflow-y-auto text-sm">
          <table className="w-full"><thead className="text-left text-xs text-dim"><tr><th className="py-1">Day</th><th>Orders</th><th className="text-right">Revenue</th></tr></thead>
            <tbody>{series.map((s) => <tr key={s.day} className="border-t border-line/50"><td className="py-1.5">{s.day}</td><td>{s.orders}</td><td className="text-right tabular-nums">{formatINR(s.revenue)}</td></tr>)}</tbody></table>
        </div>
      </div>
    );
  return (
    <div>
      <div className="relative h-56">
        {ticks.map((t, i) => (
          <div key={i} className="absolute inset-x-0 border-t border-line/50" style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="absolute -top-2.5 right-0 bg-graphite pl-2 text-[10px] tabular-nums text-dim">{formatINR(t)}</span>
          </div>
        ))}
        <div className="absolute inset-0 right-16 flex items-end" onMouseLeave={() => setHover(null)}>
          {series.map((s, i) => (
            <div key={s.day} className="relative flex h-full items-end justify-center" style={{ width: `${W}%` }} onMouseEnter={() => setHover(i)}>
              <div className="w-[62%] max-w-6 rounded-t-[4px] transition-colors" style={{ height: `${(s.revenue / max) * 100}%`, minHeight: s.revenue ? 2 : 0, background: hover === i ? "#b4efe8" : "#82DED4" }} />
              {hover === i && (
                <div className="pointer-events-none absolute bottom-full z-10 mb-2 whitespace-nowrap rounded-lg border border-line bg-ink px-3 py-2 text-xs shadow-xl">
                  <p className="text-dim">{new Date(s.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</p>
                  <p className="font-semibold tabular-nums">{formatINR(s.revenue)}</p>
                  <p className="text-mist">{s.orders} order{s.orders === 1 ? "" : "s"}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between pr-16 text-[10px] text-dim">
        <span>{series[0]?.day.slice(5)}</span><span>{series.at(-1)?.day.slice(5)}</span>
      </div>
      <button className="mt-3 text-xs text-mist underline-offset-4 hover:text-aqua hover:underline" onClick={() => setTable(true)}>View as table</button>
    </div>
  );
}

/** Horizontal bars, single series, direct value labels (few bars, so every value is labelled). */
export function RankBars({ rows }: { rows: { label: string; value: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="mb-1 flex justify-between gap-3"><span className="truncate text-porcelain/90">{r.label}</span><span className="shrink-0 tabular-nums text-mist">{formatINR(r.value)}{r.sub ? ` · ${r.sub}` : ""}</span></div>
          <div className="h-2 rounded-full bg-line/40"><div className="h-2 rounded-full bg-linear-to-r from-lavender to-aqua" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
