import { fmtDuration } from "@/lib/time";

const ICON = {
  in: "M12 3a9 9 0 1 1-7.8 4.5M16 8l-7 7M9 9.5V15h5.5",
  out: "M12 3a9 9 0 1 1-7.8 4.5M9 15l7-7M10.5 8H16v5.5",
  check: "M20 11.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19V6a1.5 1.5 0 0 1 1.5-1.5H16M8.5 11l3.5 3.5L21 5",
  days: "M5 5.5h14A1.5 1.5 0 0 1 20.5 7v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5ZM3.5 10h17M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01",
};

function Tile({ tone, icon, value, unit, label }: { tone: string; icon: keyof typeof ICON; value: string; unit?: string; label: string }) {
  return (
    <div className={"tile2 " + tone}>
      <b className="num">{value}{unit ? <small> {unit}</small> : null}</b>
      <span>{label}</span>
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d={ICON[icon]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  );
}

/** Today's punches and this period's record, as four coloured tiles. */
export function StatTiles({ inAt, outAt, late, onTime, days, since }: { inAt: string | null; outAt: string | null; late: number; onTime: number | null; days: number; since: string }) {
  return (
    <section className="tiles2" aria-label="Your attendance">
      <Tile tone="yellow" icon="in" value={inAt ?? "--:--"} label={!inAt ? "Not in yet" : late > 0 ? `In, ${fmtDuration(late)} late` : "Punched in"} />
      <Tile tone="cyan" icon="out" value={outAt ?? "--:--"} label={outAt ? "Punched out" : "Not out yet"} />
      <Tile tone="pink" icon="check" value={onTime === null ? "–" : `${onTime}%`} label="On time" />
      <Tile tone="orange" icon="days" value={String(days)} unit={days === 1 ? "day" : "days"} label={`Since ${since}`} />
    </section>
  );
}

/** A small progress ring with the number inside. */
export function Donut({ pct, label }: { pct: number; label: string }) {
  return (
    <span className="donut" role="img" aria-label={`${pct}% ${label}`}>
      <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="35" /><circle className="on" cx="40" cy="40" r="35" pathLength={100} strokeDasharray={`${Math.min(100, pct)} 100`} /></svg>
      <b className="num">{pct}%</b>
    </span>
  );
}
