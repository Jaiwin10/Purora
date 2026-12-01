"use client";
import { useMemo } from "react";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { dateTime } from "@/lib/format";
import { Card, Empty, ErrorNote, PageHeader, Spinner } from "@/components/ui";

const short = (v: unknown) => (v == null ? "" : JSON.stringify(v).replace(/[{}"]/g, "").replace(/,/g, ", ").slice(0, 120));

export default function Audit() {
  const live = useLive<any>(useMemo(() => query(collection(db, "auditLogs"), where("businessId", "==", BUSINESS_ID), orderBy("createdAt", "desc"), limit(150)), []), []);
  return (
    <>
      <PageHeader eyebrow="System" title="Audit log" />
      <Card className="reveal overflow-hidden">
        {live.loading ? <Spinner /> : live.error ? <div className="p-6"><ErrorNote error={live.error} /></div> : live.data.length === 0 ? <Empty title="No admin actions yet" /> : (
          <div className="scrollbar-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-line/70 text-left text-[11px] uppercase tracking-[.16em] text-dim"><tr><th className="px-5 py-3">When</th><th>Action</th><th>Entity</th><th>Before → after</th><th className="px-5">Actor</th></tr></thead>
              <tbody className="divide-y divide-line/40">
                {live.data.map((a) => (
                  <tr key={a.id}><td className="whitespace-nowrap px-5 py-3 text-xs text-mist">{dateTime(a.createdAt)}</td><td className="font-medium">{a.action}</td><td className="text-xs">{a.entity}/{a.entityId.slice(0, 14)}</td><td className="text-xs text-mist">{short(a.before)} → <span className="text-porcelain">{short(a.after)}</span>{a.note ? ` · ${a.note}` : ""}</td><td className="px-5 text-xs text-dim">{a.actorRole}:{a.actorUid.slice(0, 6)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
