const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O/1/I/L

/** Deterministic, human-friendly referral code derived from the user id (FNV-1a hash). */
export function referralCodeFor(uid: string): string {
  let h = 0x811c9dc5;
  let out = "";
  for (let round = 0; out.length < 6; round++) {
    for (const ch of uid + round) {
      h ^= ch.charCodeAt(0);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    let x = h;
    for (let i = 0; i < 3 && out.length < 6; i++) {
      out += ALPHABET[x % ALPHABET.length];
      x = Math.floor(x / ALPHABET.length);
    }
  }
  return `PUR-${out}`;
}

export function normalizeReferralCode(input: string): string | null {
  const s = input.trim().toUpperCase().replace(/\s+/g, "");
  const withPrefix = s.startsWith("PUR-") ? s : s.startsWith("PUR") ? `PUR-${s.slice(3)}` : `PUR-${s}`;
  return /^PUR-[A-HJ-KM-NP-Z2-9]{6}$/.test(withPrefix) ? withPrefix : null;
}

export interface ReferralPolicy {
  enabled: boolean;
  /** Store credit for the referrer once the referee qualifies. 0 = no reward configured. */
  referrerRewardPaise: number;
  /** Minimum order value (paise) of the referee's first delivered order. */
  minQualifyingOrderPaise: number;
  /** Rewards a referrer can earn in total. */
  maxRewardsPerReferrer: number;
}

export const REFERRAL_STATUSES = ["PENDING", "QUALIFIED", "REWARDED", "REJECTED"] as const;
export type ReferralStatus = (typeof REFERRAL_STATUSES)[number];

export type AttributionCheck =
  | { ok: true }
  | { ok: false; reason: "SELF_REFERRAL" | "ALREADY_ATTRIBUTED" | "UNKNOWN_CODE" | "PROGRAMME_DISABLED" | "NOT_CUSTOMER" };

export function checkAttribution(input: {
  policy: ReferralPolicy;
  refereeUid: string;
  refereeRole: string;
  refereeAlreadyReferred: boolean;
  referrerUid: string | null;
  refereeEmail: string;
  referrerEmail: string | null;
}): AttributionCheck {
  if (!input.policy.enabled) return { ok: false, reason: "PROGRAMME_DISABLED" };
  if (!input.referrerUid) return { ok: false, reason: "UNKNOWN_CODE" };
  if (input.refereeRole !== "customer") return { ok: false, reason: "NOT_CUSTOMER" };
  if (input.referrerUid === input.refereeUid) return { ok: false, reason: "SELF_REFERRAL" };
  // Same mailbox with +aliases or dots is treated as self-referral.
  if (input.referrerEmail && canonicalEmail(input.referrerEmail) === canonicalEmail(input.refereeEmail))
    return { ok: false, reason: "SELF_REFERRAL" };
  if (input.refereeAlreadyReferred) return { ok: false, reason: "ALREADY_ATTRIBUTED" };
  return { ok: true };
}

export function canonicalEmail(email: string): string {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  const base = local.split("+")[0] ?? "";
  const gmail = domain === "gmail.com" || domain === "googlemail.com";
  return `${gmail ? base.replace(/\./g, "") : base}@${gmail ? "gmail.com" : domain}`;
}

export function qualifies(policy: ReferralPolicy, firstDeliveredOrderTotal: number, rewardsAlreadyEarned: number): boolean {
  return (
    policy.enabled &&
    firstDeliveredOrderTotal >= policy.minQualifyingOrderPaise &&
    rewardsAlreadyEarned < policy.maxRewardsPerReferrer
  );
}
