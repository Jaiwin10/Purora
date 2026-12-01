"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cx } from "./ui";

/**
 * Cylindrical carousel (signature effect #9). Cards sit on a ring — rotateY(i·θ) translateZ(r) —
 * and the ring rotates with drag inertia, snapping to the nearest card. Keyboard: ←/→, Enter.
 * Pure CSS 3D transforms; no WebGL.
 */
export function Cylinder<T>({ items, render, onSelect, label, cardWidth = 260, cardHeight = 300 }: {
  items: T[];
  render: (item: T, active: boolean) => React.ReactNode;
  onSelect?: (item: T, index: number) => void;
  label: string;
  cardWidth?: number;
  cardHeight?: number;
}) {
  const n = Math.max(items.length, 1);
  const theta = 360 / Math.max(n, 3);
  const radius = Math.max(cardWidth, Math.round(cardWidth / 2 / Math.tan(Math.PI / Math.max(n, 3))) + 40);
  const [angle, setAngle] = useState(0);
  const drag = useRef<{ x: number; a: number; v: number; t: number } | null>(null);
  const raf = useRef(0);
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const active = Math.min(n - 1, ((Math.round(-angle / theta) % Math.max(n, 3)) + Math.max(n, 3)) % Math.max(n, 3));

  const snapTo = useCallback((target: number) => {
    cancelAnimationFrame(raf.current);
    if (reduce) return setAngle(target);
    const step = () => {
      setAngle((a) => {
        const d = target - a;
        if (Math.abs(d) < 0.05) return target;
        raf.current = requestAnimationFrame(step);
        return a + d * 0.14;
      });
    };
    raf.current = requestAnimationFrame(step);
  }, [reduce]);

  const go = (dir: number) => snapTo(Math.round(angle / theta) * theta - dir * theta);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const onDown = (e: React.PointerEvent) => {
    cancelAnimationFrame(raf.current);
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, a: angle, v: 0, t: performance.now() };
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const now = performance.now();
    const next = drag.current.a + (e.clientX - drag.current.x) * 0.25;
    drag.current.v = (next - angle) / Math.max(1, now - drag.current.t);
    drag.current.t = now;
    setAngle(next);
  };
  const onUp = () => {
    if (!drag.current) return;
    const projected = angle + drag.current.v * 220; // inertia
    drag.current = null;
    snapTo(Math.round(projected / theta) * theta);
  };

  if (!items.length) return null;
  return (
    <div className="relative select-none" role="listbox" aria-label={label} tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1);
        if (e.key === "ArrowLeft") go(-1);
        if (e.key === "Enter" && items[active]) onSelect?.(items[active]!, active);
      }}>
      <div className="relative mx-auto touch-pan-y" style={{ height: cardHeight + 80, perspective: 1400 }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="absolute left-1/2 top-10" style={{ width: cardWidth, height: cardHeight, marginLeft: -cardWidth / 2, transformStyle: "preserve-3d", transform: `translateZ(${-radius}px) rotateY(${angle}deg)` }}>
          {items.map((it, i) => {
            const rel = ((((i * theta + angle) % 360) + 540) % 360) - 180; // -180..180, 0 = front
            const isActive = i === active;
            return (
              <div key={i} role="option" aria-selected={isActive}
                className={cx("absolute inset-0 transition-[opacity,filter] duration-300", isActive ? "cursor-pointer" : "")}
                style={{ transform: `rotateY(${i * theta}deg) translateZ(${radius}px)`, opacity: Math.abs(rel) > 100 ? 0.08 : 1 - Math.abs(rel) / 140, filter: isActive ? "none" : "saturate(.6)", backfaceVisibility: "hidden" }}
                onClick={() => (isActive ? onSelect?.(it, i) : snapTo(-i * theta + Math.round((angle + i * theta) / 360) * 360))}>
                {render(it, isActive)}
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-3">
        <button onClick={() => go(-1)} className="rounded-full border border-line p-2 text-mist hover:text-porcelain" aria-label="Previous"><ChevronLeft className="size-4" /></button>
        <span className="min-w-16 text-center text-xs tabular-nums text-dim">{active + 1} / {items.length}</span>
        <button onClick={() => go(1)} className="rounded-full border border-line p-2 text-mist hover:text-porcelain" aria-label="Next"><ChevronRight className="size-4" /></button>
      </div>
    </div>
  );
}
