"use client";
import Image from "next/image";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { auth, firebaseConfigured } from "@/lib/firebase";
import { useAuth } from "@/lib/auth";
import { Ambient } from "@/components/shell";
import { Button, ErrorNote, Field, inputCls } from "@/components/ui";

/**
 * Liquid cursor reveal (signature effect #1, lightweight version): a trail of decaying blobs is drawn
 * to an offscreen canvas and used as a mask over a brighter layer of the scene. The logo itself is
 * never distorted — the reveal happens in the light around it.
 */
function LiquidStage() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const blobs: { x: number; y: number; r: number; life: number }[] = [];
    let raf = 0;
    let last = { x: 0, y: 0 };
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio);
      c.width = c.offsetWidth * dpr;
      c.height = c.offsetHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const move = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const v = Math.min(60, Math.hypot(x - last.x, y - last.y));
      last = { x, y };
      blobs.push({ x, y, r: 40 + v * 1.6, life: 1 });
    };
    const tick = () => {
      ctx.clearRect(0, 0, c.offsetWidth, c.offsetHeight);
      for (let i = blobs.length - 1; i >= 0; i--) {
        const b = blobs[i]!;
        b.life -= 0.012;
        if (b.life <= 0) { blobs.splice(i, 1); continue; }
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, `rgba(185,168,255,${0.34 * b.life})`);
        g.addColorStop(0.55, `rgba(255,179,138,${0.12 * b.life})`);
        g.addColorStop(1, "rgba(16,23,25,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    if (!reduce) {
      window.addEventListener("pointermove", move);
      raf = requestAnimationFrame(tick);
    }
    window.addEventListener("resize", resize);
    const vis = () => (document.hidden ? cancelAnimationFrame(raf) : !reduce && (raf = requestAnimationFrame(tick)));
    document.addEventListener("visibilitychange", vis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 size-full mix-blend-screen" aria-hidden />;
}

function LoginForm() {
  const { user, role, loading } = useAuth();
  const router = useRouter();
  const denied = useSearchParams().get("denied");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(denied ? "This account doesn't have admin access to PURORA Command." : null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && role === "admin") router.replace("/");
  }, [loading, user, role, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const t = await cred.user.getIdTokenResult(true);
      if (t.claims.role !== "admin") {
        await auth.signOut();
        setError("This account doesn't have admin access to PURORA Command.");
      }
    } catch (err: any) {
      setError(/invalid-credential|wrong-password|user-not-found/.test(err?.code ?? "") ? "Email or password is incorrect." : err?.code === "auth/too-many-requests" ? "Too many attempts. Try again in a few minutes." : "Couldn't sign in. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="reveal w-full max-w-sm space-y-5" style={{ animationDelay: ".35s" }}>
      {!firebaseConfigured && <ErrorNote error="Firebase web config is missing (NEXT_PUBLIC_FIREBASE_*). See docs/SETUP.md." />}
      <Field label="Email"><input className={inputCls} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      <Field label="Password"><input className={inputCls} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      {error && <ErrorNote error={error} />}
      {info && <p className="text-sm text-good">{info}</p>}
      <Button type="submit" className="w-full" loading={busy}>Enter Command</Button>
      <button type="button" className="w-full text-center text-xs text-mist underline-offset-4 hover:text-porcelain hover:underline" onClick={async () => {
        if (!email) return setError("Enter your email first.");
        await sendPasswordResetEmail(auth, email).catch(() => undefined);
        setInfo("If that account exists, a reset link is on its way.");
      }}>Forgot password?</button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-ink">
      <Ambient />
      <LiquidStage />
      <div className="relative z-10 mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-6 py-12 md:grid-cols-[1.1fr_1fr]">
        <div>
          <div className="reveal-img mb-10 w-fit rounded-[28px] shadow-[0_40px_120px_-30px_rgba(130,222,212,.45)]">
            <Image src="/brand/purora-tile.png" alt="PURORA" width={168} height={168} priority className="rounded-[26px]" />
          </div>
          <p className="reveal text-aurora mb-4 w-fit text-[11px] font-bold uppercase tracking-[.34em]">PURORA Command</p>
          <h1 className="reveal font-display text-5xl font-semibold leading-[1.02] tracking-tight md:text-7xl" style={{ animationDelay: ".1s" }}>
            Run the whole<br />water business<br /><span className="text-aurora">from one place.</span>
          </h1>
          <p className="reveal mt-6 max-w-md text-mist" style={{ animationDelay: ".2s" }}>Orders, dealers, service, inventory and the daily marketing engine — live from the same data your customers see.</p>
        </div>
        <div className="flex justify-center md:justify-end">
          <Suspense><LoginForm /></Suspense>
        </div>
      </div>
    </div>
  );
}
