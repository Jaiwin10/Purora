"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, Loader2, X, XCircle, ImageOff } from "lucide-react";
import { productImage } from "@/lib/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export function Button({ variant = "primary", size = "md", loading, className, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" | "quiet" | "lime"; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[background,transform,opacity] duration-200 active:scale-[.97] disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aqua",
        size === "sm" ? "h-8 px-3.5 text-xs" : "h-10 px-5 text-sm",
        variant === "primary" && "bg-linear-to-r from-lime to-aqua text-ink shadow-[0_10px_30px_-14px_rgba(215,243,106,.7)] hover:brightness-110",
        variant === "lime" && "bg-lime text-ink hover:bg-[#e2f88f]",
        variant === "ghost" && "border border-line text-porcelain hover:bg-white/5",
        variant === "quiet" && "text-mist hover:text-porcelain hover:bg-white/5",
        variant === "danger" && "border border-bad/40 text-bad hover:bg-bad/10",
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...p} className={cx("rounded-2xl border border-line/80 bg-graphite/80 backdrop-blur-sm", className)}>{children}</div>;
}

type Tone = "good" | "warn" | "bad" | "info" | "neutral" | "live";
const TONE: Record<Tone, { cls: string; Icon: typeof CheckCircle2 }> = {
  good: { cls: "text-good border-good/30 bg-good/8", Icon: CheckCircle2 },
  warn: { cls: "text-warn border-warn/30 bg-warn/8", Icon: Clock },
  bad: { cls: "text-bad border-bad/30 bg-bad/8", Icon: XCircle },
  info: { cls: "text-mineral border-mineral/30 bg-mineral/8", Icon: CircleDashed },
  neutral: { cls: "text-mist border-line bg-white/3", Icon: CircleDashed },
  live: { cls: "text-lime border-lime/30 bg-lime/8", Icon: CheckCircle2 },
};

/** Status badge: always icon + text, never colour alone. */
export function Badge({ tone = "neutral", children, icon = true }: { tone?: Tone; children: React.ReactNode; icon?: boolean }) {
  const { cls, Icon } = TONE[tone];
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide", cls)}>
      {icon && <Icon className="size-3" aria-hidden />}
      {children}
    </span>
  );
}

export const orderTone = (s: string): Tone =>
  ({ CONFIRMED: "info", PROCESSING: "warn", SHIPPED: "info", DELIVERED: "good", CANCELLED: "bad", PAYMENT_FAILED: "bad", PENDING_PAYMENT: "neutral" } as Record<string, Tone>)[s] ?? "neutral";

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-[.14em] text-dim">{label}</span>
      {children}
      {error ? <span className="block text-xs text-bad">{error}</span> : hint ? <span className="block text-xs text-dim">{hint}</span> : null}
    </label>
  );
}

export const inputCls = "w-full rounded-xl border border-line bg-ink/70 px-3.5 py-2.5 text-sm text-porcelain placeholder:text-dim outline-none transition focus:border-aqua/70 focus:ring-2 focus:ring-aqua/20";

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 py-16 text-sm text-mist justify-center" role="status">
      <Loader2 className="size-4 animate-spin text-aqua" /> {label}…
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
      <div className="mb-2 size-10 rounded-full border border-dashed border-line" />
      <p className="font-display text-base font-semibold">{title}</p>
      {body && <p className="max-w-sm text-sm text-mist">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-bad/30 bg-bad/5 p-4 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" />
      <div className="flex-1 text-porcelain/90">{error}</div>
      {onRetry && <Button size="sm" variant="ghost" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export function Thumb({ p, size = 44, className }: { p: { image?: string; imageUrl?: string | null; name?: string }; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const src = productImage(p);
  return (
    <div className={cx("relative shrink-0 overflow-hidden rounded-xl bg-[#d9d8d2]", className)} style={{ width: size, height: size }}>
      {!failed && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={p.name ?? ""} className="size-full object-cover" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <div className="grid size-full place-items-center bg-panel text-dim" title="Image not generated yet"><ImageOff className="size-1/3" /></div>
      )}
    </div>
  );
}

export function Drawer({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: React.ReactNode; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    ref.current?.focus();
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" aria-label="Close" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={cx("reveal relative flex h-full w-full flex-col border-l border-line bg-graphite outline-none", wide ? "max-w-3xl" : "max-w-xl")}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div className="font-display text-lg font-semibold">{title}</div>
          <button onClick={onClose} className="rounded-full p-2 text-mist hover:bg-white/5 hover:text-porcelain" aria-label="Close"><X className="size-4" /></button>
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

type ToastT = { id: number; tone: "good" | "bad"; text: string };
const ToastCtx = createContext<(tone: "good" | "bad", text: string) => void>(() => {});
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastT[]>([]);
  const push = useCallback((tone: "good" | "bad", text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, tone, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex flex-col gap-2" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx("reveal pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur", t.tone === "good" ? "border-good/30 bg-[#14231c]/95" : "border-bad/30 bg-[#2a1816]/95")}>
            {t.tone === "good" ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-good" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="reveal mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-aurora mb-2 w-fit text-[11px] font-bold uppercase tracking-[.28em]">{eyebrow}</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: "lime" | "aqua" | "warn" }) {
  return (
    <Card className="reveal relative overflow-hidden p-5">
      <span aria-hidden className={cx("pointer-events-none absolute -right-12 -top-12 size-36 rounded-full blur-2xl", tone === "lime" ? "bg-lime/15" : tone === "warn" ? "bg-apricot/20" : "bg-lavender/15")} />
      <span aria-hidden className="pointer-events-none absolute inset-x-5 top-0 h-px bg-linear-to-r from-transparent via-lavender/60 to-transparent" />
      <p className="text-[11px] font-bold uppercase tracking-[.2em] text-dim">{label}</p>
      <p className={cx("mt-3 font-display text-3xl font-semibold tabular-nums", tone === "lime" && "text-lime", tone === "aqua" && "text-aqua", tone === "warn" && "text-apricot")}>{value}</p>
      {sub && <p className="mt-1.5 text-xs text-mist">{sub}</p>}
    </Card>
  );
}
