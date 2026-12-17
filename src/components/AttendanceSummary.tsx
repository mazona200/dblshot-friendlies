import type { DayRow } from "@/lib/data";
import { fmtClock } from "@/lib/time";
import { hhmm, type MonthSummary, type TodayStatus } from "@/lib/attendance";
import { cairoTime, fmtDate, fmtDuration, fmtHours } from "@/lib/time";

/** Today for one person: arrived when, late by how much, when a full day is reached. */
export function TodayCard({ t, self, name, workStart, grace, today }: { t: TodayStatus; self: boolean; name: string; workStart: string; grace: number; today: string }) {
  const first = name.split(" ")[0];
  let tone = "idle", big = "", line = "", extra: string | null = null;
  if (t.kind === "off") { tone = "idle"; big = t.label; line = "No punches expected today."; }
  else if (t.kind === "not-in") {
    if (t.lateNow > 0) { tone = "bad"; big = `Running late · ${fmtDuration(t.lateNow)}`; line = `${self ? "You haven't" : `${first} hasn't`} punched in yet. Work started at ${t.startsAt}.`; }
    else { tone = "idle"; big = "Not in yet"; line = `Work starts at ${fmtClock(workStart)}. Punch in by ${hhmm(toMin(workStart) + grace)} to be on time.`; }
  } else {
    const arrived = cairoTime(t.firstIn);
    if (t.late > 0) { tone = "bad"; big = `Late by ${fmtDuration(t.late)}`; line = `Arrived at ${arrived}, after ${fmtClock(workStart)} plus ${grace} min grace.`; }
    else { tone = "ok"; big = t.early > 0 ? `On time · ${fmtDuration(t.early)} early` : "On time"; line = `Arrived at ${arrived}.`; }
    extra = t.kind === "in"
      ? `${fmtHours(t.worked)} worked so far${t.fullDayAt < 24 * 60 ? ` · a full day is reached around ${hhmm(t.fullDayAt)}` : ""}`
      : `Left at ${cairoTime(t.lastOut)} · ${fmtHours(t.worked)} worked`;
  }
  return (
    <div className={"card block today-card t-" + tone}>
      <div className="block-head"><span className="label">Today · {fmtDate(today, { weekday: "long" })}</span>{t.kind === "in" ? <span className="pill s-approved">In now</span> : t.kind === "left" ? <span className="pill s-withdrawn">Left</span> : null}</div>
      <div className="today-main">
        <span className="today-dot" aria-hidden="true" />
        <div>
          <strong className="today-big">{big}</strong>
          <p className="muted">{line}</p>
          {extra ? <p className="today-extra">{extra}</p> : null}
        </div>
      </div>
    </div>
  );
}
const toMin = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + m; };

/** The month in numbers: lateness first, then hours. */
export function MonthCard({ m, label }: { m: MonthSummary; label: string }) {
  const pct = m.expected ? Math.min(100, Math.round((m.worked / m.expected) * 100)) : 0;
  return (
    <div className="navy month-card">
      <span className="label">{label}</span>
      <div className="mc-hero">
        <div><b className="num">{fmtDuration(m.netLate)}</b><span>{m.overtime && m.lateTotal ? "late after overtime" : "late in total"}</span></div>
        <div><b className="num">{m.lateDays}</b><span>late {m.lateDays === 1 ? "day" : "days"}{m.lateDays ? ` · avg ${fmtDuration(m.avgLate)}` : ""}</span></div>
        <div><b className="num">{m.onTimeRate == null ? "–" : `${m.onTimeRate}%`}</b><span>on time ({m.onTime} of {m.present})</span></div>
        <div><b className="num">{m.avgArrival == null ? "–" : hhmm(m.avgArrival)}</b><span>average arrival</span></div>
      </div>
      <div className="mc-bar" role="img" aria-label={`${fmtHours(m.worked)} worked of ${fmtHours(m.expected)} expected so far`}>
        <div className="mc-bar-top"><span>Hours worked</span><span className="num">{fmtHours(m.worked)} <small>of {fmtHours(m.expected)} expected so far</small></span></div>
        <div className="mc-track"><i style={{ width: `${pct}%` }} /></div>
      </div>
      <dl className="mc-small">
        <div><dt>{m.overtime && m.lateTotal ? "Overtime after late" : "Overtime"}</dt><dd>{fmtDuration(m.netOvertime)}</dd></div>
        <div><dt>Short</dt><dd>{fmtDuration(m.short)}</dd></div>
        {m.earlyLeave ? <div><dt>Early leave used</dt><dd>{fmtDuration(m.earlyLeave)}</dd></div> : null}
        <div><dt>No record</dt><dd>{m.noRecord} {m.noRecord === 1 ? "day" : "days"}</dd></div>
        <div><dt>On-time streak</dt><dd>{m.streak} {m.streak === 1 ? "day" : "days"}</dd></div>
      </dl>
      {m.overtime && m.lateTotal ? <p className="mc-note">{fmtDuration(m.lateTotal)} late − {fmtDuration(m.overtime)} overtime = {m.lateTotal >= m.overtime ? `${fmtDuration(m.netLate)} late` : `${fmtDuration(m.netOvertime)} overtime`}.</p> : null}
      {m.worstLate ? <p className="mc-note">Latest arrival: {fmtDate(m.worstLate.date)}, {fmtDuration(m.worstLate.minutes)} late.</p> : null}
    </div>
  );
}

/** A bar per working day: how late each first punch-in was. */
export function LateChart({ days, today, joined }: { days: DayRow[]; today: string; joined: string }) {
  const list = days.filter((d) => d.working && d.date <= today && (d.date >= joined || d.punches.length)).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (!list.length) return null;
  const max = Math.max(30, ...list.map((d) => d.late));
  return (
    <div className="card block">
      <div className="block-head"><h2>Lateness by day</h2><span className="muted">Taller bar = later</span></div>
      <div className="late-chart" role="list">
        {list.map((d, i) => {
          const off = d.leave && d.leave.type !== "wfh";
          const state = off ? "leave" : !d.punches.length ? (d.date === today ? "future" : "missing") : d.late > 0 ? "late" : "ok";
          const h = state === "late" ? Math.max(10, Math.round((d.late / max) * 100)) : state === "ok" ? 6 : 4;
          const title = `${fmtDate(d.date)}: ${state === "late" ? `late ${fmtDuration(d.late)}` : state === "ok" ? `on time (${cairoTime(d.firstIn)})` : state === "leave" ? "on leave" : state === "missing" ? "no record" : "not in yet"}`;
          return (
            <div key={d.date} className={"lc-col lc-" + state} role="listitem" aria-label={title} title={title} style={{ "--i": i } as React.CSSProperties}>
              <span className="lc-bar" style={{ height: `${h}%` }} />
              <small>{Number(d.date.slice(8))}</small>
            </div>
          );
        })}
      </div>
      <div className="lc-legend" aria-hidden="true"><span><i className="lc-k late" />Late</span><span><i className="lc-k ok" />On time</span><span><i className="lc-k missing" />No record</span><span><i className="lc-k leave" />Leave</span></div>
    </div>
  );
}
