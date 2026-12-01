import { auth } from "./firebase";
import { config } from "./config";

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details?: unknown) {
    super(message);
  }
}

/** Calls the PURORA API with the signed-in user's Firebase ID token. */
export async function api<T = any>(path: string, init: { method?: string; body?: unknown; forceRefresh?: boolean } = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken(init.forceRefresh);
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError("NETWORK", "You seem to be offline. Check your connection and try again.", 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) throw new ApiError(json?.error?.code ?? `HTTP_${res.status}`, json?.error?.message ?? `Request failed (${res.status})`, res.status, json?.error?.details);
  return json.data as T;
}
