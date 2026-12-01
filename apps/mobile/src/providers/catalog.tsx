import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import type { Product } from "@purora/domain";
import { db } from "@/lib/firebase";
import { config } from "@/lib/config";

/**
 * One app-wide, real-time listener for the active catalogue (≈60 small documents). Screens read
 * from memory instead of each opening their own query; Firestore's cache serves it offline.
 */
interface CatalogState {
  products: Product[];
  byId: Map<string, Product>;
  loading: boolean;
  error: string | null;
}
const Ctx = createContext<CatalogState>({ products: [], byId: new Map(), loading: true, error: null });

export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<CatalogState, "byId">>({ products: [], loading: true, error: null });
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "products"), where("active", "==", true), where("businessId", "==", config.businessId)),
        (snap) => setState({ products: snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id })), loading: false, error: null }),
        (e) => setState((s) => ({ ...s, loading: false, error: e.message })),
      ),
    [],
  );
  const value = useMemo(() => ({ ...state, byId: new Map(state.products.map((p) => [p.id, p])) }), [state]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useCatalog = () => useContext(Ctx);
