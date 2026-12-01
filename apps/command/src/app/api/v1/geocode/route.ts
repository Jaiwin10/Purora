import { ApiError, ok, route } from "@/server/http";

/**
 * OpenStreetMap Nominatim proxy (search + reverse). Server-side so we can send an identifying
 * User-Agent and keep within the usage policy (≤1 request/second, cached).
 * https://operations.osmfoundation.org/policies/nominatim/
 */
const cache = new Map<string, { at: number; data: unknown }>();
let last = 0;

export const GET = route({ rpm: 30 }, async ({ req }) => {
  const q = req.nextUrl.searchParams.get("q");
  const lat = req.nextUrl.searchParams.get("lat");
  const lng = req.nextUrl.searchParams.get("lng");
  const url = q
    ? `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in&limit=6&q=${encodeURIComponent(q.slice(0, 120))}`
    : lat && lng
      ? `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${Number(lat)}&lon=${Number(lng)}`
      : null;
  if (!url) throw new ApiError(422, "VALIDATION_FAILED", "Provide q, or lat and lng.");
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 86_400_000) return ok(hit.data);
  const wait = Math.max(0, last + 1100 - Date.now());
  if (wait) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
  const res = await fetch(url, { headers: { "user-agent": "PURORA-Commerce/1.0 (address lookup)", "accept-language": "en" }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new ApiError(502, "GEOCODER_UNAVAILABLE", "Address lookup is busy. Try again in a moment.");
  const raw = await res.json();
  const list = (Array.isArray(raw) ? raw : [raw]).filter((r: any) => r && r.lat).map((r: any) => ({
    label: r.display_name as string,
    lat: Number(r.lat),
    lng: Number(r.lon),
    line1: [r.address?.house_number, r.address?.road ?? r.address?.neighbourhood].filter(Boolean).join(" ") || r.address?.suburb || "",
    line2: r.address?.suburb ?? r.address?.neighbourhood ?? "",
    city: r.address?.city ?? r.address?.town ?? r.address?.village ?? r.address?.county ?? "",
    state: r.address?.state ?? "",
    pincode: r.address?.postcode ?? "",
  }));
  cache.set(url, { at: Date.now(), data: list });
  return ok(list);
});
