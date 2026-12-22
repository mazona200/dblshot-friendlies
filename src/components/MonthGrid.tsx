import Link from "next/link";
import type { DayRow } from "@/lib/data";
import { addDays, fmtDuration, periodBounds, toT } from "@/lib/time";

type Kind = "ontime" | "late" | "home" | "leave" | "missing" | "off" | "future" | "today" | "before";
const LEGEND: [Kind, string][] = [["ontime", "On time"], ["late", "Late"], ["home", "From home"], ["leave", "Leave"], ["missing", "No record"], ["off", "Off"]];

/** The attendance period (21st to the 20th) as a calendar: one coloured square per day. Tapping a day jumps to it in the list below. */
export function MonthGrid({ month, days, today, joined }: { month: string; days: DayRow[]; today: string; joined: string }) {
  const { from, to } = periodBounds(month);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const lead = new Date(toT(from)).getUTCDay();
  const cells: { date: string; kind: Kind; title: string }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const r = byDate.get(d);
    let kind: Kind, title: string;
    if (!r || d > today) { kind = "future"; title = ""; }
    else if (r.punches.length) {
      const home = r.places.includes("home") || r.home || r.leave?.type === "wfh";
      kind = r.late ? "late" : home ? "home" : "ontime";
      title = r.late ? `Late ${fmtDuration(r.late)}` : home ? "From home" : "On time";
    } else if (r.leave && r.leave.type !== "wfh") { kind = "leave"; title = "On leave"; }
    else if (!r.working) { kind = "off"; title = "Off"; }
    else if (d === today) { kind = "today"; title = "Today"; }
    else if (d < joined) { kind = "before"; title = ""; }
    else { kind = "missing"; title = "No record"; }
    cells.push({ date: d, kind, title });
  }
  return (
    <div className="card block month-grid">
      <div className="mg-head">{["S", "M", "T", "W", "T", "F", "S"].map((w, i) => <span key={i}>{w}</span>)}</div>
      <div className="mg-days">
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} aria-hidden="true" />)}
        {cells.map((c) => {
          const n = Number(c.date.slice(8));
          const cls = `mg-day k-${c.kind}${c.date === today ? " is-today" : ""}`;
          return c.kind === "future" || c.kind === "before"
            ? <span key={c.date} className={cls}>{n}</span>
            : <Link key={c.date} href={`#d-${c.date}`} className={cls} title={c.title} aria-label={`${c.date}: ${c.title}`}>{n}</Link>;
        })}
      </div>
      <div className="mg-legend">{LEGEND.map(([k, l]) => <span key={k}><i className={`k-${k}`} />{l}</span>)}</div>
    </div>
  );
}
