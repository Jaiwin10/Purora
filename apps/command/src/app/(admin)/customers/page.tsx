"use client";
import { useMemo, useState } from "react";
import { collection, query, where } from "firebase/firestore";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { ago, formatINR } from "@/lib/format";
import { Card, Empty, ErrorNote, inputCls, PageHeader, Spinner, cx } from "@/components/ui";

export default function Customers() {
  const live = useLive<any>(useMemo(() => query(collection(db, "users"), where("businessId", "==", BUSINESS_ID), where("role", "==", "customer")), []), []);
  const [search, setSearch] = useState("");
  const rows = live.data.filter((u) => !search || `${u.fullName} ${u.email} ${u.phone}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <PageHeader eyebrow="People" title={`Customers · ${live.data.length}`}>
        <input className={cx(inputCls, "w-64")} placeholder="Name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers" />
      </PageHeader>
      <Card className="reveal overflow-hidden">
        {live.loading ? <Spinner /> : live.error ? <div className="p-6"><ErrorNote error={live.error} /></div> : rows.length === 0 ? <Empty title="No customers yet" /> : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-line/70 text-left text-[11px] uppercase tracking-[.16em] text-dim"><tr><th className="px-5 py-3">Customer</th><th>Phone</th><th>City</th><th>Referrals</th><th>Store credit</th><th className="px-5 text-right">Joined</th></tr></thead>
              <tbody className="divide-y divide-line/40">
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td className="px-5 py-3"><p className="font-medium">{u.fullName}{u.demo ? <span className="ml-2 text-xs text-dim">demo</span> : null}</p><p className="text-xs text-dim">{u.email}</p></td>
                    <td>{u.phone ?? "—"}</td>
                    <td>{u.addresses?.[0]?.city ?? "—"}</td>
                    <td>{u.referralCount ?? 0}{u.referredBy ? <span className="ml-1 text-xs text-dim">(was referred)</span> : null}</td>
                    <td className="tabular-nums">{formatINR(u.referralCredit ?? 0)}</td>
                    <td className="px-5 text-right text-xs text-dim">{ago(u.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
