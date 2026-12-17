"use client";

import { useEffect, useState } from "react";

const TZ = "Africa/Cairo";
const TICKS = Array.from({ length: 60 }, (_, i) => i);

function cairoParts(d: Date) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(d);
  const get = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return { h: get("hour") % 24, m: get("minute"), s: get("second") };
}

/** A live Cairo clock for the login stage. Renders blank on the server, then ticks every second. */
export function LoginClock() {
  // `turns` keeps counting past 60 so the second hand never spins backwards at :00.
  const [now, setNow] = useState<{ h: number; m: number; s: number; turns: number } | null>(null);
  useEffect(() => {
    const tick = () => setNow((prev) => {
      const next = cairoParts(new Date());
      return { ...next, turns: (prev?.turns ?? 0) + (prev && next.s < prev.s ? 1 : 0) };
    });
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const h = now?.h ?? 9, m = now?.m ?? 0, s = now?.s ?? 0;
  const hourDeg = (h % 12) * 30 + m * 0.5;
  const minDeg = m * 6 + s * 0.1;
  const secDeg = ((now?.turns ?? 0) * 60 + s) * 6;
  const label = now ? `${h % 12 || 12}:${String(m).padStart(2, "0")}` : "--:--";
  const period = now ? (h >= 12 ? "PM" : "AM") : "";

  return (
    <div className="lc" aria-hidden="true">
      <svg viewBox="0 0 200 200" className="lc-face">
        <circle cx="100" cy="100" r="92" className="lc-rim" />
        {TICKS.map((i) => (
          <line key={i} x1="100" y1="14" x2="100" y2={i % 5 ? 20 : 26} className={i % 5 ? "lc-tick" : "lc-tick big"} transform={`rotate(${i * 6} 100 100)`} />
        ))}
        <g className="lc-hand hour" style={{ transform: `rotate(${hourDeg}deg)` }}><line x1="100" y1="100" x2="100" y2="58" /></g>
        <g className="lc-hand min" style={{ transform: `rotate(${minDeg}deg)` }}><line x1="100" y1="100" x2="100" y2="36" /></g>
        <g className="lc-hand sec" style={{ transform: `rotate(${secDeg}deg)` }}><line x1="100" y1="112" x2="100" y2="24" /><circle cx="100" cy="24" r="3.5" /></g>
        <circle cx="100" cy="100" r="5" className="lc-pin" />
      </svg>
      <div className="lc-read"><b>{label}</b><span>{period} · Cairo</span></div>
    </div>
  );
}
