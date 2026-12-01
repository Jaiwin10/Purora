export const ROLES = ["customer", "dealer", "admin", "technician"] as const;
export type Role = (typeof ROLES)[number];

/** Roles a member of the public may request at sign-up. admin/technician are never self-assignable. */
export const SELF_SERVICE_ROLES = ["customer", "dealer"] as const satisfies readonly Role[];

export const DEALER_STATUSES = ["PENDING_APPROVAL", "APPROVED", "REJECTED", "SUSPENDED"] as const;
export type DealerStatus = (typeof DEALER_STATUSES)[number];

export const DEALER_TIERS = ["STANDARD", "SILVER", "GOLD"] as const;
export type DealerTier = (typeof DEALER_TIERS)[number];

/** Allowed admin transitions on a dealer account. */
const DEALER_TRANSITIONS: Record<DealerStatus, DealerStatus[]> = {
  PENDING_APPROVAL: ["APPROVED", "REJECTED"],
  APPROVED: ["SUSPENDED"],
  REJECTED: ["APPROVED"],
  SUSPENDED: ["APPROVED"],
};

export function canTransitionDealer(from: DealerStatus, to: DealerStatus): boolean {
  return DEALER_TRANSITIONS[from].includes(to);
}

export function isSelfServiceRole(role: string): role is (typeof SELF_SERVICE_ROLES)[number] {
  return (SELF_SERVICE_ROLES as readonly string[]).includes(role);
}
