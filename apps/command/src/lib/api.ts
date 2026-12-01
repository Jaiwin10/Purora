"use client";
import { auth } from "./firebase";

export class ApiFailure extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}

/** Calls the PURORA API with the signed-in admin's Firebase ID token. */
export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.ok) throw new ApiFailure(json?.error?.code ?? "HTTP_" + res.status, json?.error?.message ?? `Request failed (${res.status})`, res.status);
  return json.data as T;
}
