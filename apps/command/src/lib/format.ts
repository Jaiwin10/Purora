export { formatINR } from "@purora/domain";

export function ts(v: any): Date | null {
  if (!v) return null;
  if (v.toDate) return v.toDate();
  if (typeof v === "string" || typeof v === "number") return new Date(v);
  if (v.seconds) return new Date(v.seconds * 1000);
  return null;
}

export function ago(v: any) {
  const d = ts(v);
  if (!d) return "—";
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export const dateTime = (v: any) => ts(v)?.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) ?? "—";

export const productImage = (p: { image?: string; imageUrl?: string | null }) => p.imageUrl ?? (p.image ? `/${p.image}` : "");
