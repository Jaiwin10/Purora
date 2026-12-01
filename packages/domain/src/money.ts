/** All money in PURORA is stored as integer paise (1 INR = 100 paise) to avoid float drift. */
export type Paise = number;

export const rupees = (r: number): Paise => Math.round(r * 100);

export function formatINR(paise: Paise): string {
  const rupeesValue = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: rupeesValue % 1 === 0 ? 0 : 2,
  }).format(rupeesValue);
}

/** Applies a percentage discount and rounds to the nearest rupee (prices are shown in whole rupees). */
export function applyPercent(paise: Paise, percentOff: number): Paise {
  if (percentOff < 0 || percentOff > 90) throw new Error(`Invalid discount ${percentOff}`);
  const raw = paise * (1 - percentOff / 100);
  return Math.round(raw / 100) * 100;
}
