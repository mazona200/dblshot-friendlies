"use client";

import { useEffect, useState } from "react";
import { usePrefs } from "./Prefs";

type P = { name: string; at: string; label: string; tomorrow: boolean };

const until = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return "Now";
  return m < 60 ? `in ${m} min` : `in ${Math.floor(m / 60)} h ${m % 60} min`;
};

/** The empty prayer tile while the widgets load. */
export function PrayerWait() {
  return usePrefs().prefs.showPrayer ? <section className="wg"><span className="wg-label">Next prayer</span></section> : null;
}

/** Next prayer with a live countdown, today's five times, and a "remind me" switch. */
export function PrayerTile({ prayers, off }: { prayers: P[]; off: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  const { prefs, update } = usePrefs();
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
  const next = now == null ? null : prayers.find((p) => new Date(p.at).getTime() > now) ?? null;
  const on = prefs.alerts.prayer;
  if (!prefs.showPrayer) return null;
  return (
    <section className="wg wg-prayer" aria-label="Prayer times">
      <span className="wg-label">Next prayer</span>
      {next ? (
        <>
          <div className="wg-temp"><b>{next.name}</b><span className="num">{next.label}</span></div>
          <span className="wg-main">{next.tomorrow ? "Tomorrow" : until(new Date(next.at).getTime() - now!)}</span>
        </>
      ) : (
        <div className="wg-temp"><b>&nbsp;</b></div>
      )}
      <ul className="wg-prayers">
        {prayers.filter((p) => !p.tomorrow).map((p) => (
          <li key={p.name} className={next && !next.tomorrow && next.name === p.name ? "on" : ""}><span>{p.name}</span><b className="num">{p.label}</b></li>
        ))}
      </ul>
      {off ? null : <label className="wg-switch">
        <input type="checkbox" checked={on} onChange={() => update({ alerts: { ...prefs.alerts, prayer: !on } })} />
        <span>Remind me before each prayer</span>
      </label>}
    </section>
  );
}
