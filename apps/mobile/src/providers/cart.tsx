import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./auth";

export interface Line { productId: string; quantity: number }
interface CartState {
  lines: Line[];
  count: number;
  add: (productId: string, qty?: number) => void;
  set: (productId: string, qty: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  replace: (lines: Line[]) => void;
}
const Ctx = createContext<CartState>({ lines: [], count: 0, add: () => {}, set: () => {}, remove: () => {}, clear: () => {}, replace: () => {} });

/** Cart persisted per account on the device. Prices are never stored — the server quotes them. */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const key = `purora.cart.${user?.uid ?? "guest"}`;
  const [lines, setLines] = useState<Line[]>([]);
  useEffect(() => {
    AsyncStorage.getItem(key).then((v) => setLines(v ? JSON.parse(v) : [])).catch(() => setLines([]));
  }, [key]);
  const persist = useCallback((next: Line[]) => {
    setLines(next);
    AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
  }, [key]);
  const value = useMemo<CartState>(() => ({
    lines,
    count: lines.reduce((s, l) => s + l.quantity, 0),
    add: (productId, qty = 1) => {
      const ex = lines.find((l) => l.productId === productId);
      persist(ex ? lines.map((l) => (l.productId === productId ? { ...l, quantity: l.quantity + qty } : l)) : [...lines, { productId, quantity: qty }]);
    },
    set: (productId, qty) => persist(qty <= 0 ? lines.filter((l) => l.productId !== productId) : lines.map((l) => (l.productId === productId ? { ...l, quantity: qty } : l))),
    remove: (productId) => persist(lines.filter((l) => l.productId !== productId)),
    clear: () => persist([]),
    replace: (next) => persist(next),
  }), [lines, persist]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCart = () => useContext(Ctx);
