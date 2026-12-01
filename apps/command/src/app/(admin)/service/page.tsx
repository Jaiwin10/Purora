"use client";
import { useMemo, useState } from "react";
import { collection, limit, orderBy, query, where } from "firebase/firestore";
import { MapPin, UserPlus } from "lucide-react";
import { SERVICE_TYPE_LABEL, type ServiceStatus, type ServiceType } from "@purora/domain";
import { db, BUSINESS_ID } from "@/lib/firebase";
import { useLive } from "@/lib/hooks";
import { api } from "@/lib/api";
import { ago } from "@/lib/format";
import { Badge, Button, Card, Drawer, Empty, ErrorNote, Field, inputCls, PageHeader, Spinner, cx, useToast } from "@/components/ui";

const COLS: { status: ServiceStatus; label: string }[] = [
  { status: "REQUESTED", label: "New" },
  { status: "ASSIGNED", label: "Assigned" },
  { status: "IN_PROGRESS", label: "In progress" },
  { status: "COMPLETED", label: "Completed" },
];

function NewTechnician({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [busy, setBusy] = useState(false);
  return (
    <Drawer open onClose={onClose} title="Add technician">
      <form className="space-y-4" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try { await api("/api/v1/admin/technicians", { body: f }); toast("good", `${f.fullName} can now sign in to the PURORA app as a technician.`); onClose(); }
        catch (err: any) { toast("bad", err.message); } finally { setBusy(false); }
      }}>
        <p className="text-sm text-mist">Technician accounts can only be created here. Share the temporary password privately; they can change it from the app.</p>
        {(["fullName", "email", "phone", "password"] as const).map((k) => (
          <Field key={k} label={{ fullName: "Full name", email: "Email", phone: "Phone", password: "Temporary password (8+ chars)" }[k]}>
            <input required className={inputCls} type={k === "password" ? "text" : k === "email" ? "email" : "text"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} minLength={k === "password" ? 8 : undefined} />
          </Field>
        ))}
        <Button type="submit" loading={busy}>Create technician</Button>
      </form>
    </Drawer>
  );
}

function Job({ s, techs, onClose }: { s: any; techs: any[]; onClose: () => void }) {
  const toast = useToast();
  const [tech, setTech] = useState(s.technicianId ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  async function update(status: ServiceStatus) {
    setBusy(status);
    try {
      await api(`/api/v1/service/${s.id}`, { method: "PATCH", body: { status, technicianId: status === "ASSIGNED" ? tech : undefined, note: note || undefined } });
      toast("good", status === "ASSIGNED" ? "Technician assigned — customer and technician are notified." : "Request updated.");
      onClose();
    } catch (e: any) { toast("bad", e.message); } finally { setBusy(null); }
  }
  return (
    <Drawer open onClose={onClose} title={`${s.ticket} · ${SERVICE_TYPE_LABEL[s.type as ServiceType]}`}>
      <div className="space-y-6 text-sm">
        <div><p className="text-xs text-dim">Appliance</p><p className="font-semibold">{s.productName}</p></div>
        <div><p className="text-xs text-dim">Problem</p><p className="leading-relaxed">{s.description}</p></div>
        {s.photoUrl && <img src={s.photoUrl} alt="Customer photo" className="max-h-60 rounded-xl" />}
        <div className="grid grid-cols-2 gap-4">
          <div><p className="text-xs text-dim">Visit</p><p>{s.date} · {s.window}</p></div>
          <div><p className="text-xs text-dim">Customer</p><p>{s.customer?.name} · {s.customer?.phone}</p></div>
        </div>
        <div><p className="text-xs text-dim">Address</p><p>{s.address.line1}, {s.address.city} {s.address.pincode}</p>
          {s.address.lat != null && <a className="mt-1 inline-flex items-center gap-1 text-xs text-aqua hover:underline" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${s.address.lat}&mlon=${s.address.lng}#map=17/${s.address.lat}/${s.address.lng}`}><MapPin className="size-3" />Map</a>}</div>
        {s.notes?.length > 0 && <div><p className="mb-1 text-xs text-dim">Notes</p><ul className="space-y-1">{s.notes.map((n: any, i: number) => <li key={i}>• {n.text} <span className="text-dim">({n.by})</span></li>)}</ul></div>}
        {s.partsUsed?.length > 0 && <div><p className="mb-1 text-xs text-dim">Parts used</p><ul>{s.partsUsed.map((p: any) => <li key={p.productId}>{p.quantity} × {p.name}</li>)}</ul></div>}
        {s.status !== "COMPLETED" && s.status !== "CANCELLED" && (
          <div className="space-y-4 rounded-2xl border border-line/70 bg-ink/40 p-5">
            {(s.status === "REQUESTED" || s.status === "ASSIGNED") && (
              <Field label="Technician">
                <select className={inputCls} value={tech} onChange={(e) => setTech(e.target.value)}>
                  <option value="">Choose…</option>
                  {techs.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
                </select>
              </Field>
            )}
            <Field label="Note (optional)"><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <div className="flex flex-wrap gap-2">
              {(s.status === "REQUESTED" || s.status === "ASSIGNED") && <Button disabled={!tech} loading={busy === "ASSIGNED"} onClick={() => update("ASSIGNED")}>{s.status === "ASSIGNED" ? "Reassign" : "Assign"}</Button>}
              {s.status !== "IN_PROGRESS" && <Button variant="danger" loading={busy === "CANCELLED"} onClick={() => confirm("Cancel this service request?") && update("CANCELLED")}>Cancel request</Button>}
            </div>
            <p className="text-xs text-dim">Technicians start and complete jobs (with notes and parts) from the PURORA app.</p>
          </div>
        )}
      </div>
    </Drawer>
  );
}

export default function ServiceDesk() {
  const jobs = useLive<any>(useMemo(() => query(collection(db, "serviceRequests"), where("businessId", "==", BUSINESS_ID), orderBy("createdAt", "desc"), limit(150)), []), []);
  const techs = useLive<any>(useMemo(() => query(collection(db, "users"), where("businessId", "==", BUSINESS_ID), where("role", "==", "technician")), []), []);
  const [open, setOpen] = useState<any>(null);
  const [addTech, setAddTech] = useState(false);
  return (
    <>
      <PageHeader eyebrow="Operate" title="Service desk">
        <span className="text-sm text-mist">{techs.data.length} technician{techs.data.length === 1 ? "" : "s"}</span>
        <Button variant="ghost" onClick={() => setAddTech(true)}><UserPlus className="size-4" /> Add technician</Button>
      </PageHeader>
      {jobs.loading ? <Spinner /> : jobs.error ? <ErrorNote error={jobs.error} /> : jobs.data.length === 0 ? <Empty title="No service requests yet" body="Bookings from the app land in the New column." /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLS.map((c) => {
            const items = jobs.data.filter((j) => j.status === c.status);
            return (
              <div key={c.status} className="rounded-2xl border border-line/60 bg-ink/30 p-3">
                <p className="mb-3 flex items-center justify-between px-2 text-xs font-bold uppercase tracking-[.2em] text-dim">{c.label}<span className="text-mist">{items.length}</span></p>
                <div className="space-y-2.5">
                  {items.map((j) => (
                    <button key={j.id} onClick={() => setOpen(j)} className={cx("reveal block w-full rounded-xl border border-line/70 bg-graphite p-3.5 text-left transition hover:border-aqua/40", jobs.fresh.has(j.id) && "row-new")}>
                      <div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-aqua">{j.ticket}</span><span className="text-[11px] text-dim">{ago(j.createdAt)}</span></div>
                      <p className="mt-1.5 text-sm font-medium">{SERVICE_TYPE_LABEL[j.type as ServiceType]}</p>
                      <p className="truncate text-xs text-mist">{j.productName}</p>
                      <p className="mt-2 text-xs text-dim">{j.date} · {j.window} · {j.address?.city}</p>
                      {j.technicianName && <Badge tone="info">{j.technicianName}</Badge>}
                    </button>
                  ))}
                  {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-dim">Nothing here</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {open && <Job s={jobs.data.find((j) => j.id === open.id) ?? open} techs={techs.data} onClose={() => setOpen(null)} />}
      {addTech && <NewTechnician onClose={() => setAddTech(false)} />}
    </>
  );
}
