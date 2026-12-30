import Link from "next/link";
import { SplitText } from "@/components/motion";
import { redirect } from "next/navigation";
import { requireUser, seesEveryone, tracksAttendance } from "@/lib/auth";
import { PAYROLL_COLUMNS, payrollFor, type PayrollRow } from "@/lib/payroll";
import { getSettings } from "@/lib/data";
import { dailyFor } from "@/lib/dailyReport";
import { LEAVE_TYPES, leaveTypeOf } from "@/lib/leave";
import { cairoDate, cairoTime, fmtDate, fmtDuration, fmtN, fmtPeriod, isMonth, periodBounds, periodOf, shiftMonth } from "@/lib/time";
import { Person } from "@/components/Brand";

const HIGHLIGHT = new Set(["leek", "aaleek", "unpaid", "noRecord", "missingOut"]);
const GROUPS = [
  { key: "time", label: "Time" },
  { key: "leave", label: "Leave" },
  { key: "flags", label: "Flags" },
] as const;

const SORTS = {
  name: { label: "Name", by: (a: PayrollRow, b: PayrollRow) => a.name.localeCompare(b.name) },
  leek: { label: "Most leek", by: (a: PayrollRow, b: PayrollRow) => b.leek - b.aaleek - (a.leek - a.aaleek) },
  aaleek: { label: "Most 3aleek", by: (a: PayrollRow, b: PayrollRow) => a.leek - a.aaleek - (b.leek - b.aaleek) },
} as const;
type SortKey = keyof typeof SORTS;

const days = (n: number) => `${fmtN(n)} ${n === 1 ? "day" : "days"}`;
const sum = (r: PayrollRow) => `${fmtDuration(r.extra)} extra − ${fmtDuration(r.missing)} missing`;

/** Days HR has to look at. They are counted as days, never as hours. */
function toSort(r: PayrollRow) {
  return [
    r.noRecord ? { n: r.noRecord, text: "absent with no leave" } : null,
    r.missingOut ? { n: r.missingOut, text: "with no punch-out" } : null,
    r.unpaid ? { n: r.unpaid, text: "unpaid leave" } : null,
  ].filter((x) => x !== null);
}

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string; sort?: string; user?: string }> }) {
  const u = await requireUser();
  const own = !seesEveryone(u); // employees only ever load their own row
  if (own && !tracksAttendance(u)) redirect("/");
  const sp = await searchParams;
  const month = isMonth(sp.month) ? sp.month : periodOf(cairoDate());
  const sort: SortKey = sp.sort && sp.sort in SORTS ? (sp.sort as SortKey) : "name";
  const who = own ? u.id : Number(sp.user) || undefined;
  const [all, s, daily] = await Promise.all([payrollFor(month, who), getSettings(), who ? dailyFor(month, who) : []]);
  const rows = [...all].sort((a, b) => SORTS[sort].by(a, b) || a.name.localeCompare(b.name));
  const one = who ? rows[0] : undefined;
  const waiting = rows.reduce((a, r) => a + r.waiting, 0);
  const href = (m: string, so: SortKey = sort, id = own ? undefined : who) => `/payroll?month=${m}${so === "name" ? "" : `&sort=${so}`}${id ? `&user=${id}` : ""}`;
  const viewOnly = u.isHr && !u.isAdmin && !u.isCeo && !u.isOwner;
  const groupSpan = (g: string) => PAYROLL_COLUMNS.filter((c) => c.group === g).length;
  const title = one && !own ? one.name : "Leek wa el 3aleek";
  const list = daily.filter(({ day: d, figures: f }) => d.working || d.punches.length || f.extra).reverse();

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">{own ? "ليك وعليك · Only you, HR and management" : one ? "Leek wa el 3aleek" : viewOnly ? "HR · view only" : "ليك وعليك · Private"}</span><SplitText text={title} /></div>
        <div className="month-step">
          <Link prefetch={false} className="btn" href={href(shiftMonth(month, -1))} aria-label="Previous period">‹</Link>
          <strong>{fmtPeriod(month)}</strong>
          <Link prefetch={false} className="btn" href={href(shiftMonth(month, 1))} aria-label="Next period">›</Link>
        </div>
        <div className="row-wrap">
          {one && !own ? <>
            <Link prefetch={false} className="btn" href={href(month, sort, 0)}>Everyone</Link>
            <Link prefetch={false} className="btn" href={`/attendance?month=${month}&user=${one.id}`}>Attendance</Link>
          </> : <>
            <a className="btn primary" style={{ padding: "10px 20px" }} href={`/api/payroll?month=${month}`} title="One row per person per day: punch in, punch out, extra and missing time">Daily CSV <span className="arr" aria-hidden="true">↓</span></a>
            <a className="btn" href={`/api/payroll?month=${month}&type=summary`} title="One row per person with the totals">Totals CSV <span className="arr" aria-hidden="true">↓</span></a>
          </>}
        </div>
      </div>

      {waiting ? (
        <div className="warn-line">{waiting} {waiting === 1 ? "request in this period is" : "requests in this period are"} still waiting for approval.</div>
      ) : null}

      {one ? (
        <section className="navy bal" aria-label="Balance">
          <span className="label">{one.leek ? "Leek · ليك" : one.aaleek ? "3aleek · عليك" : "Even"}</span>
          <b className="bal-big num">{fmtDuration(one.leek || one.aaleek)}</b>
          <p>{one.leek ? `${own ? "You worked" : "Worked"} more than needed. Nothing to make up.` : one.aaleek && cairoDate() > periodBounds(month).to ? "Missing time that wasn't made up before this period closed." : one.aaleek ? `Still to make up by ${fmtDate(periodBounds(month).to, { weekday: undefined, year: undefined })}.` : "Nothing extra and nothing to make up."}</p>
          <div className="bal-sum">
            <span><small>Extra</small><b className="num">{fmtDuration(one.extra)}</b></span>
            <i aria-hidden="true">−</i>
            <span><small>Missing</small><b className="num">{fmtDuration(one.missing)}</b></span>
            <i aria-hidden="true">=</i>
            <span><small>{one.aaleek ? "3aleek" : "Leek"}</small><b className="num">{fmtDuration(one.leek || one.aaleek)}</b></span>
          </div>
        </section>
      ) : null}
      {one && toSort(one).length ? (
        <div className="warn-line bal-days"><b>To sort out with HR (not in the hours above)</b>{toSort(one).map((x) => <span key={x.text}>{days(x.n)} {x.text}</span>)}</div>
      ) : null}

      <details className="card block bal-how" open={own || undefined}>
        <summary><h2>How is it counted?</h2></summary>
        <ul>
          <li><b>Extra</b> is time after your {fmtN(s.dayHours)} hours, plus any work on a day off.</li>
          <li><b>Missing</b> is time under your {fmtN(s.dayHours)} hours, from coming late or leaving early. Approved late arrivals and early leaves are not counted.</li>
          <li><b>Extra covers missing.</b> What&apos;s left is leek (for you) or 3aleek (to make up).</li>
        </ul>
        <p className="hint">Example: you come 1 hour late and stay 1 hour later, so the day is even. If you leave at the normal time, 1 hour is missing. Today counts once it&apos;s over.</p>
      </details>

      {one ? (
        <section className="stack">
          <h2>Day by day</h2>
          {list.length ? <ul className="bal-list">
            {list.map(({ day: d, today, figures: f }) => {
              const last = d.punches.at(-1);
              const leave = d.leave && d.leave.type !== "wfh" ? LEAVE_TYPES[leaveTypeOf(d.leave.type)].label : null;
              return (
                <li key={d.date}>
                  <span className="bal-date"><b>{fmtDate(d.date, { year: undefined })}</b><small>{d.punches.length ? `${cairoTime(d.firstIn!)} → ${last?.outAt ? cairoTime(last.outAt) : today ? "now" : "?"}` : leave ? `${leave} leave` : today ? "Not in yet" : "No punches"}</small></span>
                  <span className="bal-note">{[f.late ? `${fmtDuration(f.late)} late` : "", f.excused ? `${fmtDuration(f.excused)} excused` : "", !d.working ? "day off" : "", leave && d.punches.length ? `${leave} leave` : ""].filter(Boolean).join(" · ")}</span>
                  {today ? <b className="nil">Counts tomorrow</b>
                    : f.open ? <b className="fix">Forgot to punch out</b>
                    : f.absent ? <b className="fix">Absent</b>
                    : f.extra ? <b className="up num">+{fmtDuration(f.extra)}</b>
                    : f.missing ? <b className="down num">−{fmtDuration(f.missing)}</b>
                    : <b className="nil">{leave && !d.punches.length ? "On leave" : "Even"}</b>}
                </li>
              );
            })}
          </ul> : <p className="muted">No days to show in this period.</p>}
          <p className="hint">{own ? "Something wrong? Ask HR to fix the day from Attendance." : "To fix a day, open Attendance."}</p>
        </section>
      ) : rows.length ? (
        <section className="stack">
          <div className="leek-bar">
            <h2>Everyone</h2>
            <nav className="seg" aria-label="Sort">
              {(Object.keys(SORTS) as SortKey[]).map((k) => (
                <Link prefetch={false} key={k} href={href(month, k)} aria-current={k === sort ? "true" : undefined} scroll={false}>{SORTS[k].label}</Link>
              ))}
            </nav>
          </div>
          <ul className="bal-list people">
            {rows.map((r) => (
              <li key={r.id}>
                <Link prefetch={false} href={href(month, sort, r.id)} title="See every day">
                  <Person name={r.name} sub={r.team ?? undefined} small />
                  <span className="bal-note">{sum(r)}</span>
                  <b className={"num " + (r.leek ? "up" : r.aaleek ? "down" : "nil")}><small>{r.leek ? "Leek" : r.aaleek ? "3aleek" : "Even"}</small>{r.leek || r.aaleek ? fmtDuration(r.leek || r.aaleek) : "0m"}</b>
                  {toSort(r).length || r.waiting ? <span className="bal-chips">
                    {toSort(r).map((x) => <span key={x.text} className="leek-chip warn">{days(x.n)} {x.text}</span>)}
                    {r.waiting ? <span className="pill s-pending">{r.waiting} waiting</span> : null}
                  </span> : null}
                </Link>
              </li>
            ))}
          </ul>
          <p className="hint">Tap a person to see how each day adds up. Absent days and forgotten punch-outs are listed as days, not taken from the hours.</p>
        </section>
      ) : (
        <p className="muted">{own || who ? "Nothing to show for this period." : "No employees yet. Add people on the People page."}</p>
      )}

      {rows.length && !who ? (
        <details className="leek-full">
          <summary>Full table <small>every column, same as the Totals CSV</small></summary>
          <div className="table-wrap leek-table">
            <table className="wide">
              <thead>
                <tr className="leek-groups">
                  <th />
                  {GROUPS.map((g) => <th key={g.key} colSpan={groupSpan(g.key)}>{g.label}</th>)}
                </tr>
                <tr>
                  <th>Employee</th>
                  {PAYROLL_COLUMNS.map((c) => <th key={c.key} className={HIGHLIGHT.has(c.key) ? "hl" : ""}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><Link prefetch={false} href={href(month, sort, r.id)} style={{ textDecoration: "none" }} title="See every day"><Person name={r.name} sub={r.team ?? undefined} small /></Link></td>
                    {PAYROLL_COLUMNS.map((c) => {
                      const v = r[c.key] as number;
                      return <td key={c.key} className={(v ? "" : "z ") + (HIGHLIGHT.has(c.key) ? "hl" : "")}>{c.key === "waiting" && v ? <span className="pill s-pending">{v} waiting</span> : v ? (c.fmt === "dur" ? fmtDuration(v) : fmtN(v)) : "–"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </div>
  );
}
