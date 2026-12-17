"use client";

import { useEffect, useRef } from "react";

/** Counts a number up from zero when it first appears. */
export function CountUp({ value, decimals = 0, ms = 900 }: { value: number; decimals?: number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce), (hover: none), (max-width: 760px)").matches) return;
    const fmt = (n: number) => (decimals ? n.toFixed(decimals) : String(Math.round(n)));
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / ms);
      el.textContent = fmt(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
      else el.textContent = Number.isInteger(value) ? String(value) : value.toFixed(1);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, decimals, ms]);
  return <span ref={ref} className="num">{Number.isInteger(value) ? value : value.toFixed(1)}</span>;
}
