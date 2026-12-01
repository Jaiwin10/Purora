export const EVENT_TYPES = [
  "ORDER_PLACED",
  "ORDER_CONFIRMED",
  "ORDER_PROCESSING",
  "ORDER_SHIPPED",
  "ORDER_DELIVERED",
  "ORDER_CANCELLED",
  "PAYMENT_SUCCESS",
  "PAYMENT_FAILED",
  "DEALER_APPLIED",
  "DEALER_APPROVED",
  "DEALER_REJECTED",
  "DEALER_SUSPENDED",
  "SERVICE_BOOKED",
  "SERVICE_ASSIGNED",
  "SERVICE_COMPLETED",
  "LOW_STOCK",
  "MAINTENANCE_DUE",
  "REFERRAL_QUALIFIED",
  "CAMPAIGN_PUBLISHED",
  "CAMPAIGN_FAILED",
  "WHATSAPP_STATUS_PUBLISHED",
  "WHATSAPP_STATUS_FAILED",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export type Channel = "push" | "email" | "sms";

/** Which channels each event fans out to for the affected user. Admin-facing events go to admins via push only. */
export const EVENT_CHANNELS: Record<EventType, Channel[]> = {
  ORDER_PLACED: ["push", "email", "sms"],
  ORDER_CONFIRMED: ["push", "email"],
  ORDER_PROCESSING: ["push"],
  ORDER_SHIPPED: ["push", "email", "sms"],
  ORDER_DELIVERED: ["push", "email"],
  ORDER_CANCELLED: ["push", "email"],
  PAYMENT_SUCCESS: ["push"],
  PAYMENT_FAILED: ["push"],
  DEALER_APPLIED: ["push", "email"],
  DEALER_APPROVED: ["push", "email"],
  DEALER_REJECTED: ["email"],
  DEALER_SUSPENDED: ["email"],
  SERVICE_BOOKED: ["push", "email"],
  SERVICE_ASSIGNED: ["push", "sms"],
  SERVICE_COMPLETED: ["push", "email"],
  LOW_STOCK: ["push", "email"],
  MAINTENANCE_DUE: ["push", "email"],
  REFERRAL_QUALIFIED: ["push"],
  CAMPAIGN_PUBLISHED: ["push"],
  CAMPAIGN_FAILED: ["push"],
  WHATSAPP_STATUS_PUBLISHED: ["push"],
  WHATSAPP_STATUS_FAILED: ["push"],
};

export interface OutboxMessage {
  event: EventType;
  /** Recipient uid, or "admins" for the admin group. */
  to: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  /** Deterministic key: one notification per (event, entity, recipient). Used as the outbox doc id. */
  dedupeKey: string;
}

export function dedupeKey(event: EventType, entityId: string, to: string): string {
  return `${event}__${entityId}__${to}`.replace(/[^A-Za-z0-9_-]/g, "_");
}
