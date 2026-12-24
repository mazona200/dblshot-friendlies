import Link from "next/link";
import type { Activity } from "@/lib/activity";
import { addDays, fmtDate, fmtDuration, toT, WEEKDAYS } from "@/lib/time";
import { BreakTile } from "./BreakTile";
import { Tile } from "./Tile";

export function CalIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="3" y="9" width="18" height="12" rx="3" fill="currentColor" opacity=".45" /><path d="M7 2.5v3M17 2.5v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><path d="M6 4h12a3 3 0 0 1 3 3v2H3V7a3 3 0 0 1 3-3Z" fill="currentColor" />
      <path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** "9:58 AM" as a big time with a small AM/PM. */
function Clock({ t }: { t: string }) {
  const [n, ap] = t.split(" ");
  return <>{n.padStart(5, "0")} <small>{ap}</small></>;
}

/** Today at a glance: punched in, punched out, break left and overtime. */
export function Overview({ today, first, out, working, overtime, since }: { today: string; first: { at: string; late: number } | null; out: string | null; working: boolean; overtime: number; since: string }) {
  const h = Math.floor(overtime / 60), m = overtime % 60; // shown as 1:47 h, or 26 min
  return (
    <section className="overview" aria-label="Overview">
      <div className="block-head">
        <h2>Overview</h2>
        <Link prefetch={false} href="/calendar" className="date-pill"><CalIcon />{fmtDate(today, { year: "numeric" })}</Link>
      </div>
      <div className="ov-grid">
        <Tile icon="in" title="Punch in" href="/attendance" value={first ? <Clock t={first.at} /> : "--:--"} pill={!first ? { text: "n/a", tone: "none" } : first.late ? { text: "Late", tone: "bad" } : { text: "On time", tone: "good" }}
          note={!first ? "Not punched in yet" : first.late ? `${fmtDuration(first.late)} late` : "Punched in on time"} />
        <Tile icon="out" title="Punch out" href="/attendance" value={out ? <Clock t={out} /> : "--:--"} pill={out ? { text: "Done", tone: "plain" } : { text: "n/a", tone: "none" }}
          note={out ? "See you next time" : working ? "You're still working" : "Not yet"} />
        <BreakTile />
        <Tile icon="over" title="Overtime" href="/attendance" value="Total" side={h ? <>{h}:{String(m).padStart(2, "0")} <small>h</small></> : <>{m} <small>min</small></>} note={`Since ${since}`} />
      </div>
    </section>
  );
}

export function ActivityCard({ a }: { a: Activity }) {
  return (
    <li className="act">
      <span className="ov-ico"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="currentColor" opacity=".4" /><path d={a.kind === "in" ? "M15.5 8.5l-7 7M8.5 10v5.5H14" : "M8.5 15.5l7-7M10 8.5h5.5V14"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <span className="act-what"><b>{a.kind === "in" ? "Punch in" : "Punch out"}</b><small>{a.date}</small></span>
      {a.pill ? <span className={"ov-pill " + a.pill.tone}>{a.pill.text}</span> : null}
      <span className="act-time num"><Clock t={a.time} /></span>
      {a.note ? <span className="act-note">{a.note}</span> : null}
      {a.place ? <span className="act-place"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2a8 8 0 0 0-8 8c0 5.5 8 12 8 12s8-6.5 8-12a8 8 0 0 0-8-8Z" fill="currentColor" opacity=".4" /><circle cx="12" cy="10" r="3.5" fill="currentColor" /></svg>{a.place}</span> : null}
    </li>
  );
}

export function RecentActivity({ items }: { items: Activity[] }) {
  return (
    <section className="stack recent" aria-label="Recent activity">
      <div className="block-head"><h2>Recent activity</h2><Link prefetch={false} href="/attendance" className="more-link">See all</Link></div>
      {items.length ? <ul className="acts">{items.map((a) => <ActivityCard key={a.key} a={a} />)}</ul> : <p className="act-none">Your punches show up here.</p>}
    </section>
  );
}

/** Black strip with the seven days of a week; the picked day is highlighted. */
export function DayStrip({ day, today, href }: { day: string; today: string; href: (d: string) => string }) {
  const start = addDays(day, -new Date(toT(day)).getUTCDay());
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <nav className="day-strip" aria-label="Days">
      <Link prefetch={false} scroll={false} href={href(addDays(day, -7))} className="ds-step" aria-label="Week before">‹</Link>
      {week.map((d, i) => (
        <Link prefetch={false} scroll={false} key={d} href={href(d)} className={d > today ? "later" : undefined} aria-current={d === day ? "date" : undefined} aria-label={fmtDate(d, { weekday: "long" })}>
          <small>{WEEKDAYS[i]}</small><b className="num">{Number(d.slice(8))}</b>
        </Link>
      ))}
      <Link prefetch={false} scroll={false} href={href(addDays(day, 7))} className="ds-step" aria-label="Week after">›</Link>
    </nav>
  );
}

/** The drawn map above the punch button. Decoration: it isn't a real location. */
export function PunchMap({ place, label, time }: { place: string; label: string; time: string }) {
  return (
    <div className="pmap">
      <span className="pmap-ring" aria-hidden="true"><i /><svg viewBox="0 0 24 24" width="26" height="26"><circle cx="12" cy="8" r="4.5" fill="currentColor" opacity=".45" /><ellipse cx="12" cy="17.5" rx="7" ry="4.5" fill="currentColor" /></svg></span>
      <span className="pmap-chip"><small>Location</small><b>{place}</b></span>
      <span className="pmap-chip"><small>{label}</small><b>{time}</b></span>
    </div>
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
