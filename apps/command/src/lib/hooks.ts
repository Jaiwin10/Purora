"use client";
import { useEffect, useRef, useState } from "react";
import { onSnapshot, type Query, type DocumentReference } from "firebase/firestore";
import { api } from "./api";

/** Real-time Firestore query with loading/error state. The listener is torn down on unmount. */
export function useLive<T = any>(q: Query | null, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: (T & { id: string })[]; loading: boolean; error: string | null; fresh: Set<string> }>({ data: [], loading: true, error: null, fresh: new Set() });
  const first = useRef(true);
  useEffect(() => {
    if (!q) return;
    first.current = true;
    return onSnapshot(
      q,
      (snap) => {
        const fresh = new Set<string>();
        if (!first.current) snap.docChanges().forEach((c) => c.type !== "removed" && fresh.add(c.doc.id));
        first.current = false;
        setState({ data: snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })), loading: false, error: null, fresh });
      },
      (err) => setState((s) => ({ ...s, loading: false, error: err.message })),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

export function useLiveDoc<T = any>(ref: DocumentReference | null, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: (T & { id: string }) | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null });
  useEffect(() => {
    if (!ref) return;
    return onSnapshot(ref, (d) => setState({ data: d.exists() ? { ...(d.data() as T), id: d.id } : null, loading: false, error: null }), (e) => setState({ data: null, loading: false, error: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** One-shot API fetch with reload. */
export function useApi<T = any>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({ data: null, loading: true, error: null });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    api<T>(path).then((data) => alive && setState({ data, loading: false, error: null })).catch((e) => alive && setState({ data: null, loading: false, error: e.message }));
    return () => { alive = false; };
  }, [path, n]);
  return { ...state, reload: () => setN((x) => x + 1) };
}
