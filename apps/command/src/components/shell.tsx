"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import {
  LayoutGrid, Package, Boxes, Store, Wrench, ShieldCheck, Sparkles, Send, Plug, Settings, ScrollText, Users, LogOut, ReceiptText,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cx, Spinner, ToastProvider } from "./ui";

const NAV = [
  { group: "Operate", items: [
    { href: "/", label: "Overview", icon: LayoutGrid },
    { href: "/orders", label: "Orders", icon: ReceiptText },
    { href: "/service", label: "Service desk", icon: Wrench },
    { href: "/dealers", label: "Dealers", icon: Store },
  ] },
  { group: "Catalogue", items: [
    { href: "/products", label: "Products", icon: Package },
    { href: "/inventory", label: "Inventory", icon: Boxes },
  ] },
  { group: "People", items: [
    { href: "/customers", label: "Customers", icon: Users },
    { href: "/care", label: "Care Passports", icon: ShieldCheck },
  ] },
  { group: "Growth", items: [
    { href: "/growth", label: "Growth Studio", icon: Sparkles },
    { href: "/publishing", label: "Publishing", icon: Send },
  ] },
  { group: "System", items: [
    { href: "/integrations", label: "Integrations", icon: Plug },
    { href: "/settings", label: "Settings", icon: Settings },
    { href: "/audit", label: "Audit log", icon: ScrollText },
  ] },
];

export function Ambient({ mode = "command" }: { mode?: "command" | "growth" }) {
  return (
    <>
      <div className="ambient" data-mode={mode} aria-hidden><span /><span /><span /><span /></div>
      <div className="grain" aria-hidden />
    </>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, role, loading, signOut } = useAuth();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!loading && (!user || role !== "admin")) router.replace(`/login${user && role !== "admin" ? "?denied=1" : ""}`);
  }, [loading, user, role, router]);

  if (loading || !user || role !== "admin") return <div className="min-h-screen bg-ink"><Ambient /><Spinner label="Checking your access" /></div>;

  return (
    <ToastProvider>
      <Ambient mode={path.startsWith("/growth") ? "growth" : "command"} />
      <div className="relative z-10 flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line/70 bg-ink/60 px-4 py-6 backdrop-blur-xl lg:flex">
          <Link href="/" className="mb-8 flex items-center gap-3 px-2">
            <Image src="/brand/purora-tile-192.png" alt="PURORA" width={36} height={36} className="rounded-[9px]" priority />
            <div className="leading-tight">
              <p className="font-display text-sm font-semibold tracking-[.18em]">PURORA</p>
              <p className="text-aurora text-[10px] font-bold uppercase tracking-[.3em]">Command</p>
            </div>
          </Link>
          <nav className="scrollbar-thin flex-1 space-y-6 overflow-y-auto" aria-label="Main">
            {NAV.map((g) => (
              <div key={g.group}>
                <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.26em] text-dim">{g.group}</p>
                <ul className="space-y-0.5">
                  {g.items.map(({ href, label, icon: Icon }) => {
                    const active = href === "/" ? path === "/" : path.startsWith(href);
                    return (
                      <li key={href}>
                        <Link href={href} className={cx("group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition", active ? "bg-linear-to-r from-lavender/20 via-aqua/5 to-transparent text-porcelain" : "text-mist hover:bg-white/4 hover:text-porcelain")}>
                          <Icon className={cx("size-4", active ? "text-aqua" : "text-dim group-hover:text-mist")} />
                          {label}
                          {active && <span className="ml-auto size-1.5 rounded-full bg-lime shadow-[0_0_10px_rgba(215,243,106,.8)]" />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
          <div className="mt-4 border-t border-line/70 pt-4">
            <p className="truncate px-3 text-xs text-mist">{user.email}</p>
            <button onClick={() => signOut().then(() => router.replace("/login"))} className="mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-mist hover:bg-white/4 hover:text-porcelain">
              <LogOut className="size-4" /> Sign out
            </button>
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex items-center gap-2 overflow-x-auto border-b border-line/70 bg-ink/80 px-4 py-3 backdrop-blur-xl lg:hidden">
            <Image src="/brand/purora-tile-192.png" alt="PURORA" width={28} height={28} className="rounded-md" />
            {NAV.flatMap((g) => g.items).map(({ href, label }) => (
              <Link key={href} href={href} className={cx("whitespace-nowrap rounded-full px-3 py-1.5 text-xs", (href === "/" ? path === "/" : path.startsWith(href)) ? "bg-aqua/15 text-aqua" : "text-mist")}>{label}</Link>
            ))}
          </header>
          <main className="mx-auto max-w-[1400px] px-4 py-8 md:px-8 md:py-10">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
