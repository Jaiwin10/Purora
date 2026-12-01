import "server-only";
/**
 * Fixed-window, per-instance limiter. Serverless instances don't share memory, so this is a
 * first line of defence against bursts from one client, not a global quota.
 */
const hits = new Map<string, { count: number; reset: number }>();
export function rateLimit(key: string, perMinute: number): boolean {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { count: 1, reset: now + 60_000 });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    return true;
  }
  h.count++;
  return h.count <= perMinute;
}
