export interface MaintenanceItem {
  label: string;
  /** Interval in months as configured on the product. Never inferred. */
  intervalMonths: number;
}

export interface ScheduleEntry {
  label: string;
  dueDate: string; // YYYY-MM-DD
  status: "OVERDUE" | "DUE_SOON" | "UPCOMING";
}

export function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export function daysBetween(aIso: string, bIso: string): number {
  return Math.round((Date.parse(bIso) - Date.parse(aIso)) / 86_400_000);
}

/**
 * Next due date for each configured maintenance item, measured from the last service of that
 * item (or installation if never serviced).
 */
export function maintenanceSchedule(
  installedOn: string,
  items: MaintenanceItem[],
  lastServiced: Record<string, string>,
  today: string,
  dueSoonDays = 30,
): ScheduleEntry[] {
  return items
    .map((item) => {
      const base = lastServiced[item.label] ?? installedOn;
      const dueDate = addMonths(base, item.intervalMonths);
      const days = daysBetween(today, dueDate);
      const status: ScheduleEntry["status"] = days < 0 ? "OVERDUE" : days <= dueSoonDays ? "DUE_SOON" : "UPCOMING";
      return { label: item.label, dueDate, status };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function warrantyStatus(purchasedOn: string, warrantyMonths: number, today: string) {
  const expiresOn = addMonths(purchasedOn, warrantyMonths);
  const daysLeft = daysBetween(today, expiresOn);
  return { expiresOn, daysLeft, active: daysLeft >= 0, expiringSoon: daysLeft >= 0 && daysLeft <= 45 };
}
