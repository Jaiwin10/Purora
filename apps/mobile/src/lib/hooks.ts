import { useEffect, useState } from "react";
import { onSnapshot, type DocumentReference, type Query } from "firebase/firestore";
import AsyncStorage from "@react-native-async-storage/async-storage";

/** Turns Firestore errors into something a customer can act on. */
export function friendly(e: { code?: string; message: string }) {
  if (e.code === "permission-denied") return "You don't have access to this, or your session has ended. Sign in again.";
  if (e.code === "unavailable") return "You seem to be offline. We'll update this when you reconnect.";
  if (e.code === "failed-precondition") return "This view isn't ready yet. Please try again shortly.";
  return "Something went wrong loading this. Please try again.";
}

/** Real-time query bound to the component's lifetime. Pass null to skip (e.g. signed out). */
export function useLive<T = any>(q: Query | null, deps: unknown[]) {
  const [s, setS] = useState<{ data: (T & { id: string })[]; loading: boolean; error: string | null }>({ data: [], loading: !!q, error: null });
  useEffect(() => {
    if (!q) return;
    return onSnapshot(q, (snap) => setS({ data: snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })), loading: false, error: null }), (e) => setS((x) => ({ ...x, loading: false, error: friendly(e) })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return s;
}

export function useLiveDoc<T = any>(ref: DocumentReference | null, deps: unknown[]) {
  const [s, setS] = useState<{ data: (T & { id: string }) | null; loading: boolean; error: string | null }>({ data: null, loading: !!ref, error: null });
  useEffect(() => {
    if (!ref) return;
    return onSnapshot(ref, (d) => setS({ data: d.exists() ? { ...(d.data() as T), id: d.id } : null, loading: false, error: null }), (e) => setS({ data: null, loading: false, error: friendly(e) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return s;
}

const RECENT = "purora.recentlyViewed";
export async function pushRecentlyViewed(id: string) {
  const cur: string[] = JSON.parse((await AsyncStorage.getItem(RECENT).catch(() => null)) ?? "[]");
  await AsyncStorage.setItem(RECENT, JSON.stringify([id, ...cur.filter((x) => x !== id)].slice(0, 12))).catch(() => undefined);
}
export function useRecentlyViewed() {
  const [ids, setIds] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(RECENT).then((v) => setIds(v ? JSON.parse(v) : [])).catch(() => undefined);
  }, []);
  return ids;
}
