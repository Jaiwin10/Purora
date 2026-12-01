export const SERVICE_TYPES = ["INSTALLATION", "REPAIR", "FILTER_CHANGE", "PREVENTIVE_MAINTENANCE", "INSPECTION"] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const SERVICE_STATUSES = ["REQUESTED", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

const SERVICE_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  REQUESTED: ["ASSIGNED", "CANCELLED"],
  ASSIGNED: ["IN_PROGRESS", "ASSIGNED", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED"],
  COMPLETED: [],
  CANCELLED: [],
};

export function canTransitionService(from: ServiceStatus, to: ServiceStatus): boolean {
  return SERVICE_TRANSITIONS[from].includes(to);
}

export const SERVICE_TYPE_LABEL: Record<ServiceType, string> = {
  INSTALLATION: "Installation",
  REPAIR: "Repair",
  FILTER_CHANGE: "Filter change",
  PREVENTIVE_MAINTENANCE: "Preventive maintenance",
  INSPECTION: "Inspection",
};

/** Bookable slots: next N days, three windows/day. Sundays are closed. */
export const SERVICE_WINDOWS = ["09:00-12:00", "12:00-15:00", "15:00-18:00"] as const;

export function availableServiceDates(from: Date, days = 10): string[] {
  const out: string[] = [];
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  while (out.length < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}
