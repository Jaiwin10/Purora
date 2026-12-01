export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "CONFIRMED",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "PAYMENT_FAILED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_METHODS = ["RAZORPAY", "COD"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_STATUSES = ["CREATED", "PAID", "FAILED", "PENDING_COLLECTION", "COLLECTED", "REFUND_PENDING", "REFUNDED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

type Actor = "admin" | "customer" | "system";

const TRANSITIONS: Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>> = {
  PENDING_PAYMENT: { CONFIRMED: ["system"], PAYMENT_FAILED: ["system"], CANCELLED: ["customer", "admin", "system"] },
  PAYMENT_FAILED: { CONFIRMED: ["system"], CANCELLED: ["customer", "admin", "system"] },
  CONFIRMED: { PROCESSING: ["admin"], CANCELLED: ["customer", "admin"] },
  PROCESSING: { SHIPPED: ["admin"], CANCELLED: ["admin"] },
  SHIPPED: { DELIVERED: ["admin"] },
  DELIVERED: {},
  CANCELLED: {},
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  return TRANSITIONS[from][to]?.includes(actor) ?? false;
}

export function nextAdminStatuses(from: OrderStatus): OrderStatus[] {
  return (Object.entries(TRANSITIONS[from]) as [OrderStatus, Actor[]][])
    .filter(([, actors]) => actors.includes("admin"))
    .map(([s]) => s);
}

/** Statuses that hold reserved stock. Cancelling from these returns stock to inventory. */
export const STOCK_HOLDING: OrderStatus[] = ["PENDING_PAYMENT", "PAYMENT_FAILED", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Awaiting payment",
  CONFIRMED: "Confirmed",
  PROCESSING: "Being packed",
  SHIPPED: "On the way",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  PAYMENT_FAILED: "Payment failed",
};

/** Customer-facing progress steps, used by the tracking timeline. */
export const ORDER_PROGRESS: OrderStatus[] = ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"];

/** Unpaid online orders release their stock after this many minutes (enforced by the sweeper job). */
export const PAYMENT_HOLD_MINUTES = 30;
