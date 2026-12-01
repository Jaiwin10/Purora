import "server-only";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  addMonths, canTransitionService, maintenanceSchedule, SERVICE_TYPE_LABEL, warrantyStatus,
  type ServiceStatus, type ServiceType,
} from "@purora/domain";
import type { z } from "zod";
import type { RegisterApplianceSchema, ServiceBookingSchema } from "@purora/domain";
import { adminDb } from "../firebase-admin";
import { env } from "../env";
import { ApiError } from "../http";
import { enqueue } from "../outbox";
import { audit } from "../audit";
import { moveStock } from "./orders";
import type { Caller } from "../auth";

const db = () => adminDb();
const today = () => new Date().toISOString().slice(0, 10);

/** Registers an appliance and creates its Care Passport. Maintenance intervals come from the product record. */
export async function registerAppliance(caller: Caller, input: z.infer<typeof RegisterApplianceSchema>) {
  const product = (await db().collection("products").doc(input.productId).get()).data();
  if (!product || product.businessId !== env.businessId) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  if (!["ro", "uv", "uf", "multi", "dispenser", "pump"].includes(product.category))
    throw new ApiError(422, "NOT_REGISTRABLE", "Only purifiers, dispensers and pumps can be registered.");
  if (input.installedOn < input.purchasedOn) throw new ApiError(422, "VALIDATION_FAILED", "Installation date can't be before the purchase date.");
  if (input.purchasedOn > today()) throw new ApiError(422, "VALIDATION_FAILED", "Purchase date can't be in the future.");
  if (input.orderId) {
    const order = (await db().collection("orders").doc(input.orderId).get()).data();
    if (!order || order.userId !== caller.uid) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found.");
  }
  const ref = db().collection("registrations").doc();
  await ref.set({
    id: ref.id,
    userId: caller.uid,
    businessId: env.businessId,
    productId: input.productId,
    productName: product.name,
    productImage: product.image,
    category: product.category,
    platform: product.platform ?? null,
    serialNumber: input.serialNumber ?? null,
    purchasedOn: input.purchasedOn,
    installedOn: input.installedOn,
    warrantyMonths: product.warrantyMonths,
    warrantyExpiresOn: addMonths(input.purchasedOn, product.warrantyMonths),
    maintenance: product.maintenance ?? [],
    lastServiced: {},
    orderId: input.orderId ?? null,
    serviceCount: 0,
    createdAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id };
}

export async function bookService(caller: Caller, input: z.infer<typeof ServiceBookingSchema>) {
  if (input.date <= today()) throw new ApiError(422, "VALIDATION_FAILED", "Choose a date from tomorrow onwards.");
  const product = (await db().collection("products").doc(input.productId).get()).data();
  if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found.");
  if (input.registrationId) {
    const reg = (await db().collection("registrations").doc(input.registrationId).get()).data();
    if (!reg || reg.userId !== caller.uid) throw new ApiError(404, "NOT_FOUND", "Registered appliance not found.");
  }
  const user = (await db().collection("users").doc(caller.uid).get()).data() ?? {};
  const ref = db().collection("serviceRequests").doc();
  const ticket = `SRV-${ref.id.slice(0, 6).toUpperCase()}`;
  await db().runTransaction(async (tx) => {
    tx.set(ref, {
      id: ref.id, ticket, businessId: env.businessId, userId: caller.uid,
      customer: { name: user.fullName ?? input.address.name, phone: input.address.phone, email: caller.email },
      productId: input.productId, productName: product.name, registrationId: input.registrationId ?? null,
      type: input.type, description: input.description, date: input.date, window: input.window,
      address: input.address, photoUrl: input.photoUrl ?? null,
      status: "REQUESTED", technicianId: null, technicianName: null, notes: [], partsUsed: [],
      history: [{ status: "REQUESTED", at: Timestamp.now(), by: `customer:${caller.uid}` }],
      createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
    });
    enqueue(tx, { event: "SERVICE_BOOKED", entityId: ref.id, to: caller.uid, title: `Service booked · ${ticket}`, body: `${SERVICE_TYPE_LABEL[input.type as ServiceType]} on ${input.date}, ${input.window}. We'll assign a technician shortly.`, data: { serviceId: ref.id } });
    enqueue(tx, { event: "SERVICE_BOOKED", entityId: ref.id, to: "admins", title: `New service request ${ticket}`, body: `${SERVICE_TYPE_LABEL[input.type as ServiceType]} for ${product.name} — ${input.address.city}, ${input.date}.`, data: { serviceId: ref.id }, channels: ["push"] });
  });
  return { id: ref.id, ticket };
}

export async function updateService(
  caller: Caller,
  id: string,
  input: { status: ServiceStatus; technicianId?: string; note?: string; partsUsed?: { productId: string; quantity: number }[] },
) {
  const ref = db().collection("serviceRequests").doc(id);
  await db().runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data();
    if (!s || s.businessId !== env.businessId) throw new ApiError(404, "NOT_FOUND", "Service request not found.");
    const isAdmin = caller.role === "admin";
    const isTech = caller.role === "technician" && s.technicianId === caller.uid;
    const isOwner = caller.uid === s.userId;
    if (!isAdmin && !isTech && !(isOwner && input.status === "CANCELLED")) throw new ApiError(403, "FORBIDDEN", "You can't update this request.");
    if (isTech && !["IN_PROGRESS", "COMPLETED"].includes(input.status)) throw new ApiError(403, "FORBIDDEN", "Technicians can start and complete jobs only.");
    if (input.status !== s.status && !canTransitionService(s.status, input.status))
      throw new ApiError(409, "INVALID_TRANSITION", `Can't move a ${s.status} request to ${input.status}.`);

    const patch: Record<string, unknown> = { status: input.status, updatedAt: FieldValue.serverTimestamp() };
    let techName: string | null = s.technicianName;
    let techSnap = null;
    if (input.status === "ASSIGNED") {
      if (!isAdmin || !input.technicianId) throw new ApiError(422, "VALIDATION_FAILED", "Choose a technician to assign.");
      techSnap = await tx.get(db().collection("users").doc(input.technicianId));
      const t = techSnap.data();
      if (!t || t.role !== "technician" || t.businessId !== env.businessId) throw new ApiError(404, "NOT_FOUND", "Technician not found.");
      techName = t.fullName;
      Object.assign(patch, { technicianId: input.technicianId, technicianName: t.fullName, technicianPhone: t.phone ?? null });
    }
    // Parts: read product docs before any writes (Firestore transactions require reads first).
    const parts = input.status === "COMPLETED" ? input.partsUsed ?? [] : [];
    const partSnaps = parts.length ? await tx.getAll(...parts.map((p) => db().collection("products").doc(p.productId))) : [];
    const regRef = s.registrationId ? db().collection("registrations").doc(s.registrationId) : null;
    const reg = input.status === "COMPLETED" && regRef ? (await tx.get(regRef)).data() : null;

    partSnaps.forEach((ps, i) => {
      if (!ps.exists) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Part not found.");
      moveStock(tx, ps.ref, ps.data() as any, -parts[i]!.quantity, "SERVICE_PART", { serviceId: id, actorUid: caller.uid });
    });
    if (parts.length) patch.partsUsed = parts.map((p, i) => ({ ...p, name: partSnaps[i]!.data()!.name }));
    if (input.note) patch.notes = FieldValue.arrayUnion({ text: input.note, by: caller.role, at: Timestamp.now() });
    patch.history = FieldValue.arrayUnion({ status: input.status, at: Timestamp.now(), by: `${caller.role}:${caller.uid}` });
    if (input.status === "COMPLETED") patch.completedAt = FieldValue.serverTimestamp();
    tx.update(ref, patch);

    if (reg && regRef) {
      const day = today();
      const items: { label: string }[] = reg.maintenance ?? [];
      const serviced = s.type === "PREVENTIVE_MAINTENANCE" ? items.map((m) => m.label) : s.type === "FILTER_CHANGE" ? items.slice(0, 1).map((m) => m.label) : [];
      const lastServiced = { ...(reg.lastServiced ?? {}) };
      for (const label of serviced) lastServiced[label] = day;
      tx.update(regRef, { lastServiced, serviceCount: FieldValue.increment(1), lastServiceAt: day });
    }
    if (isAdmin) audit({ actorUid: caller.uid, actorRole: "admin", action: "service.update", entity: "serviceRequests", entityId: id, before: { status: s.status }, after: { status: input.status, technicianId: input.technicianId } }, tx);

    if (input.status === "ASSIGNED") {
      enqueue(tx, { event: "SERVICE_ASSIGNED", entityId: `${id}_${input.technicianId}`, to: s.userId, title: `Technician assigned · ${s.ticket}`, body: `${techName} will visit on ${s.date}, ${s.window}.`, data: { serviceId: id } });
      enqueue(tx, { event: "SERVICE_ASSIGNED", entityId: `${id}_${input.technicianId}`, to: input.technicianId!, title: `New job ${s.ticket}`, body: `${SERVICE_TYPE_LABEL[s.type as ServiceType]} · ${s.address.city} · ${s.date} ${s.window}`, data: { serviceId: id }, channels: ["push"] });
    }
    if (input.status === "COMPLETED")
      enqueue(tx, { event: "SERVICE_COMPLETED", entityId: id, to: s.userId, title: `Service completed · ${s.ticket}`, body: "Your appliance's Care Passport has been updated.", data: { serviceId: id } });
  });
  return { id, status: input.status };
}

/** Daily: notifies owners whose maintenance is due within 7 days or overdue (once per item per due date). */
export async function maintenanceReminders() {
  const snap = await db().collection("registrations").where("businessId", "==", env.businessId).limit(500).get();
  let sent = 0;
  for (const d of snap.docs) {
    const r = d.data();
    const due = maintenanceSchedule(r.installedOn, r.maintenance ?? [], r.lastServiced ?? {}, today(), 7).filter((x) => x.status !== "UPCOMING");
    for (const item of due) {
      await db().runTransaction(async (tx) => {
        enqueue(tx, {
          event: "MAINTENANCE_DUE", entityId: `${d.id}_${item.label}_${item.dueDate}`, to: r.userId,
          title: `${item.label} ${item.status === "OVERDUE" ? "overdue" : "due soon"}`,
          body: `${r.productName}: ${item.label.toLowerCase()} ${item.status === "OVERDUE" ? "was due" : "is due"} on ${item.dueDate}. Book a service in PURORA Care.`,
          data: { registrationId: d.id },
        });
      });
      sent++;
    }
    const w = warrantyStatus(r.purchasedOn, r.warrantyMonths ?? 0, today());
    void w;
  }
  return { registrations: snap.size, reminders: sent };
}
