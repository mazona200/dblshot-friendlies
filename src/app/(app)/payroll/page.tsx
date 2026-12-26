import Link from "next/link";
import { SplitText } from "@/components/motion";
import { redirect } from "next/navigation";
import { requireUser, seesEveryone, tracksAttendance } from "@/lib/auth";
import { PAYROLL_COLUMNS, payrollFor, type PayrollRow } from "@/lib/payroll";
import { getSettings } from "@/lib/data";
import { cairoDate, fmtDuration, fmtMonth, fmtN, fmtPeriod, isMonth, periodOf, shiftMonth } from "@/lib/time";
import { Person } from "@/components/Brand";

const HIGHLIGHT = new Set(["netOvertime", "short", "netLate", "unpaid", "noRecord"]);
const GROUPS = [
  { key: "time", label: "Time" },
  { key: "leave", label: "Leave" },
  { key: "flags", label: "Flags" },
] as const;

const SORTS = {
  name: { label: "Name", by: (a: PayrollRow, b: PayrollRow) => a.name.localeCompare(b.name) },
  overtime: { label: "Most overtime", by: (a: PayrollRow, b: PayrollRow) => b.netOvertime - a.netOvertime },
  short: { label: "Most short", by: (a: PayrollRow, b: PayrollRow) => b.short - a.short },
  late: { label: "Most late", by: (a: PayrollRow, b: PayrollRow) => b.netLate - a.netLate },
} as const;
type SortKey = keyof typeof SORTS;

const days = (n: number) => `${fmtN(n)} ${n === 1 ? "day" : "days"}`;
const pct = (worked: number, expected: number) => (expected ? Math.min(100, Math.round((worked / expected) * 100)) : 0);

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ month?: string; sort?: string }> }) {
  const u = await requireUser();
  const own = !seesEveryone(u); // employees only ever load their own row
  if (own && !tracksAttendance(u)) redirect("/");
  const sp = await searchParams;
  const month = isMonth(sp.month) ? sp.month : periodOf(cairoDate());
  const sort: SortKey = sp.sort && sp.sort in SORTS ? (sp.sort as SortKey) : "name";
  const [all, s] = await Promise.all([payrollFor(month, own ? u.id : undefined), getSettings()]);
  const rows = [...all].sort((a, b) => SORTS[sort].by(a, b) || a.name.localeCompare(b.name));
  const waiting = rows.reduce((a, r) => a + r.waiting, 0);
  const totals = Object.fromEntries(PAYROLL_COLUMNS.map((c) => [c.key, rows.reduce((a, r) => a + (r[c.key] as number), 0)])) as Record<keyof PayrollRow, number>;
  const href = (m: string, so: SortKey = sort) => `/payroll?month=${m}${so === "name" ? "" : `&sort=${so}`}`;
  const dayHref = (id: number) => `/attendance?month=${month}${own ? "" : `&user=${id}`}`;
  const viewOnly = u.isHr && !u.isAdmin && !u.isCeo && !u.isOwner;
  const groupSpan = (g: string) => PAYROLL_COLUMNS.filter((c) => c.group === g).length;

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">{own ? "ليك وعليك · Only you, HR and management" : viewOnly ? "HR · view only" : "ليك وعليك · Private"}</span><SplitText text="Leek wa el 3aleek" /></div>
        <div className="month-step">
          <Link prefetch={false} className="btn" href={href(shiftMonth(month, -1))} aria-label="Previous period">‹</Link>
          <strong>{fmtPeriod(month)}</strong>
          <Link prefetch={false} className="btn" href={href(shiftMonth(month, 1))} aria-label="Next period">›</Link>
        </div>
        <div className="row-wrap">
          <a className="btn primary" style={{ padding: "10px 20px" }} href={`/api/payroll?month=${month}`} title="One row per person per day: punch in, punch out, late and overtime">Daily CSV <span className="arr" aria-hidden="true">↓</span></a>
          <a className="btn" href={`/api/payroll?month=${month}&type=summary`} title="One row per person with the totals">Totals CSV <span className="arr" aria-hidden="true">↓</span></a>
        </div>
      </div>

      {waiting ? (
        <div className="warn-line">{waiting} {waiting === 1 ? "request touching this period is" : "requests touching this period are"} still waiting for approval{own ? "." : ". Decide them before running payroll."}</div>
      ) : null}

      <section className="leek-sum">
        <div className="navy leek-hours">
          <span className="label">{fmtPeriod(month)}{own ? "" : ` · ${rows.length} ${rows.length === 1 ? "person" : "people"}`}</span>
          <div className="leek-big">
            <b>{fmtDuration(totals.worked)}</b>
            <span>worked of {fmtDuration(totals.expected)} expected so far</span>
          </div>
          <div className="leek-meter on-navy" aria-hidden="true"><i style={{ width: `${pct(totals.worked, totals.expected)}%` }} /></div>
          <span className="muted">{days(totals.present)} present · {fmtN(totals.homeDays)} from home · {fmtN(totals.wfh)} WFH</span>
        </div>
        <div className="leek-side plus">
          <span className="leek-tag">Leek <small>{own ? "in your favour" : "owed to the team"}</small></span>
          <dl>
            <div><dt>Overtime <small>after late</small></dt><dd className={totals.netOvertime ? undefined : "nil"}>{totals.netOvertime ? fmtDuration(totals.netOvertime) : "–"}</dd></div>
            <div><dt>Weekend / holiday</dt><dd className={totals.weekendDays ? undefined : "nil"}>{totals.weekendDays ? days(totals.weekendDays) : "–"}</dd></div>
          </dl>
        </div>
        <div className="leek-side minus">
          <span className="leek-tag">3aleek <small>{own ? "against you" : "against the team"}</small></span>
          <dl>
            <div><dt>Short</dt><dd className={totals.short ? undefined : "nil"}>{totals.short ? fmtDuration(totals.short) : "–"}</dd></div>
            <div><dt>Late <small>after overtime</small></dt><dd className={totals.netLate ? undefined : "nil"}>{totals.netLate ? fmtDuration(totals.netLate) : "–"}</dd></div>
            <div><dt>Unpaid</dt><dd className={totals.unpaid ? undefined : "nil"}>{totals.unpaid ? days(totals.unpaid) : "–"}</dd></div>
            <div><dt>No record</dt><dd className={totals.noRecord ? undefined : "nil"}>{totals.noRecord ? days(totals.noRecord) : "–"}</dd></div>
          </dl>
        </div>
      </section>

      {rows.length ? (
        <section className="stack">
          <div className="leek-bar">
            <h2>{own ? "Your details" : "Everyone"}</h2>
            {own ? null : <nav className="seg" aria-label="Sort">
              {(Object.keys(SORTS) as SortKey[]).map((k) => (
                <Link prefetch={false} key={k} href={href(month, k)} aria-current={k === sort ? "true" : undefined} scroll={false}>{SORTS[k].label}</Link>
              ))}
            </nav>}
          </div>
          <ul className="leek-list">
            {rows.map((r) => {
              const leave = [
                r.annual + r.casual ? `${fmtN(r.annual + r.casual)} annual` : "",
                r.sick ? `${fmtN(r.sick)} sick` : "",
                r.wfh ? `${fmtN(r.wfh)} WFH` : "",
                r.other ? `${fmtN(r.other)} other` : "",
              ].filter(Boolean);
              return (
                <li key={r.id}>
                  <Link prefetch={false} href={dayHref(r.id)} className="leek-row" title="See every day">
                    <div className="leek-who">
                      <Person name={r.name} sub={r.team ?? undefined} small />
                      <div className="leek-work">
                        <span><b>{fmtDuration(r.worked)}</b> of {fmtDuration(r.expected)}</span>
                        <span className="muted">{r.present}/{r.workingDays} days</span>
                      </div>
                      <div className="leek-meter" aria-hidden="true"><i style={{ width: `${pct(r.worked, r.expected)}%` }} /></div>
                    </div>
                    <dl className="leek-col plus">
                      <dt className="leek-tag">Leek</dt>
                      <dd><span>Overtime</span><b className={r.netOvertime ? undefined : "nil"} title={r.overtime && r.lateMin ? `${fmtDuration(r.overtime)} overtime − ${fmtDuration(r.lateMin)} late` : undefined}>{r.netOvertime ? fmtDuration(r.netOvertime) : "–"}</b></dd>
                      <dd><span>Weekend</span><b className={r.weekendDays ? undefined : "nil"}>{r.weekendDays ? days(r.weekendDays) : "–"}</b></dd>
                    </dl>
                    <dl className="leek-col minus">
                      <dt className="leek-tag">3aleek</dt>
                      <dd><span>Short</span><b className={r.short ? undefined : "nil"}>{r.short ? fmtDuration(r.short) : "–"}</b></dd>
                      <dd><span>Late</span><b className={r.netLate ? undefined : "nil"} title={r.overtime && r.lateMin ? `${fmtDuration(r.lateMin)} late − ${fmtDuration(r.overtime)} overtime` : undefined}>{r.netLate ? `${fmtDuration(r.netLate)} · ${r.lateDays}d` : "–"}</b></dd>
                      {r.overtime && r.lateMin ? <dd className="leek-net"><span>{fmtDuration(Math.min(r.overtime, r.lateMin))} of late covered by overtime</span></dd> : null}
                      <dd><span>Unpaid</span><b className={r.unpaid ? undefined : "nil"}>{r.unpaid ? days(r.unpaid) : "–"}</b></dd>
                      <dd><span>No record</span><b className={r.noRecord ? undefined : "nil"}>{r.noRecord ? days(r.noRecord) : "–"}</b></dd>
                    </dl>
                    {leave.length || r.homeDays || r.missingOut || r.waiting ? (
                      <div className="leek-tags">
                        {leave.map((t) => <span key={t} className="leek-chip">{t}</span>)}
                        {r.homeDays ? <span className="leek-chip">{days(r.homeDays)} from home</span> : null}
                        {r.missingOut ? <span className="leek-chip warn">{r.missingOut} no punch-out</span> : null}
                        {r.waiting ? <span className="pill s-pending">{r.waiting} waiting</span> : null}
                      </div>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <p className="muted">{own ? "Nothing to show for this period." : "No employees yet. Add people on the People page."}</p>
      )}

      {rows.length ? (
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
                    <td><Link prefetch={false} href={dayHref(r.id)} style={{ textDecoration: "none" }} title="See every day"><Person name={r.name} sub={r.team ?? undefined} small /></Link></td>
                    {PAYROLL_COLUMNS.map((c) => {
                      const v = r[c.key] as number;
                      return <td key={c.key} className={(v ? "" : "z ") + (HIGHLIGHT.has(c.key) ? "hl" : "")}>{c.key === "waiting" && v ? <span className="pill s-pending">{v} waiting</span> : v ? (c.fmt === "dur" ? fmtDuration(v) : fmtN(v)) : "–"}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
              {own ? null : <tfoot>
                <tr><td>Total</td>{PAYROLL_COLUMNS.map((c) => <td key={c.key} className={HIGHLIGHT.has(c.key) ? "hl" : ""}>{c.key === "workingDays" ? "" : c.fmt === "dur" ? fmtDuration(totals[c.key]) : fmtN(totals[c.key])}</td>)}</tr>
              </tfoot>}
            </table>
          </div>
        </details>
      ) : null}

      <p className="hint">
        A normal day is {fmtN(s.dayHours)} hours{own ? "" : " (change it in Settings)"}. <b>Overtime</b> is time beyond that on a working day plus all time on weekends and holidays.
        <b> Short</b> is time missing against expected hours, including days with no record. <b>Late</b> adds up how late each first punch-in was. Overtime pays back late time first, so the cards show what&apos;s left: <b>late after overtime</b> and <b>overtime after late</b>. The table and download keep both the totals and what&apos;s left.
        Today isn&apos;t counted until it&apos;s over. {own ? "Tap your card to see each day. Something wrong? Ask HR to fix it from Attendance." : "Tap a person to see their days."}
      </p>
    </div>
  );
}
