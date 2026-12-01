"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { onIdTokenChanged, signOut as fbSignOut, type User } from "firebase/auth";
import { auth } from "./firebase";

interface AuthState {
  user: User | null;
  role: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState>({ user: null, role: null, loading: true, signOut: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Omit<AuthState, "signOut">>({ user: null, role: null, loading: true });
  useEffect(
    () =>
      onIdTokenChanged(auth, async (user) => {
        if (!user) return setState({ user: null, role: null, loading: false });
        const t = await user.getIdTokenResult();
        setState({ user, role: (t.claims.role as string) ?? null, loading: false });
      }),
    [],
  );
  return <Ctx.Provider value={{ ...state, signOut: () => fbSignOut(auth) }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
