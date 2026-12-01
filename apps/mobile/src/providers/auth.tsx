import { createContext, useContext, useEffect, useState } from "react";
import { onIdTokenChanged, signOut as fbSignOut, type User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

export interface Profile {
  uid: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: "customer" | "dealer" | "admin" | "technician";
  businessId: string;
  referralCode: string;
  referralCredit: number;
  referralCount: number;
  referredBy?: string;
  addresses: any[];
  favourites: string[];
  recentlyViewed?: string[];
  dealer?: { status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "SUSPENDED"; tier: "STANDARD" | "SILVER" | "GOLD"; businessName: string; city: string; gstin?: string | null; reason?: string | null };
}

type State =
  | { status: "loading"; user: null; profile: null }
  | { status: "signedOut"; user: null; profile: null }
  | { status: "needsProfile"; user: User; profile: null }
  | { status: "ready"; user: User; profile: Profile };

const Ctx = createContext<State & { signOut: () => Promise<void> }>({ status: "loading", user: null, profile: null, signOut: async () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>({ status: "loading", user: null, profile: null });
  useEffect(() => {
    let unsubProfile: (() => void) | undefined;
    const unsub = onIdTokenChanged(auth, (user) => {
      unsubProfile?.();
      if (!user) return setState({ status: "signedOut", user: null, profile: null });
      setState((cur) => (cur.status === "ready" && cur.user.uid === user.uid ? cur : { status: "loading", user: null, profile: null }));
      // The profile is live: e.g. a dealer sees approval the moment an admin grants it.
      unsubProfile = onSnapshot(
        doc(db, "users", user.uid),
        (snap) => setState(snap.exists() ? { status: "ready", user, profile: { ...(snap.data() as Profile), uid: user.uid } } : { status: "needsProfile", user, profile: null }),
        () => setState({ status: "needsProfile", user, profile: null }),
      );
    });
    return () => {
      unsub();
      unsubProfile?.();
    };
  }, []);
  return <Ctx.Provider value={{ ...state, signOut: () => fbSignOut(auth) }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);
export const useProfile = () => {
  const s = useAuth();
  return s.status === "ready" ? s.profile : null;
};
