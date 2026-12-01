"use client";
import { useMemo } from "react";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { maintenanceSchedule, warrantyStatus } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { Badge, Card, Empty, ErrorNote, PageHeader, Spinner, Thumb } from "@/components/ui";

export default function CarePassports() {
  const live = useLive<any>(useMemo(() => query(collection(db, "registrations"), where("businessId", "==", BUSINESS_ID), orderBy("createdAt", "desc"), limit(200)), []), []);
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHeader eyebrow="People" title="Care Passports" />
      <p className="mb-6 max-w-2xl text-sm text-mist">Every registered appliance, with its warranty and maintenance schedule. Intervals come from each product's configured maintenance plan; due dates move forward when a technician completes a service.</p>
      {live.loading ? <Spinner /> : live.error ? <ErrorNote error={live.error} /> : live.data.length === 0 ? <Empty title="No registered appliances yet" body="Customers register purifiers from the Care tab in the app." /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {live.data.map((r) => {
            const sched = maintenanceSchedule(r.installedOn, r.maintenance ?? [], r.lastServiced ?? {}, today);
            const w = warrantyStatus(r.purchasedOn, r.warrantyMonths ?? 0, today);
            return (
              <Card key={r.id} className="reveal flex gap-4 p-5">
                <Thumb p={{ image: r.productImage, name: r.productName }} size={72} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-semibold">{r.productName}</p>{r.demo && <span className="text-xs text-dim">demo</span>}</div>
                  <p className="text-xs text-dim">Serial {r.serialNumber ?? "—"} · installed {r.installedOn} · {r.serviceCount} service{r.serviceCount === 1 ? "" : "s"}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Badge tone={!w.active ? "bad" : w.expiringSoon ? "warn" : "good"}>{w.active ? `Warranty to ${w.expiresOn}` : `Warranty ended ${w.expiresOn}`}</Badge>
                    {sched.map((s) => <Badge key={s.label} tone={s.status === "OVERDUE" ? "bad" : s.status === "DUE_SOON" ? "warn" : "neutral"}>{s.label}: {s.dueDate}</Badge>)}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
