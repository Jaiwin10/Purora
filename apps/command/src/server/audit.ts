import "server-only";
import { FieldValue, type Transaction } from "firebase-admin/firestore";
import { adminDb } from "./firebase-admin";
import { env } from "./env";

export interface AuditEntry {
  actorUid: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  note?: string;
}

export function audit(entry: AuditEntry, tx?: Transaction) {
  const ref = adminDb().collection("auditLogs").doc();
  const data = { ...entry, businessId: env.businessId, createdAt: FieldValue.serverTimestamp() };
  if (tx) tx.set(ref, data);
  else return ref.set(data);
}
