import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { allUsers, getSettings } from "@/lib/data";
import { runsDesk } from "@/lib/desk";
import { avatarUrl, documentsFor } from "@/lib/files";
import { KINDS, requestHistory, STATE_CLASS, STATES, type Entry, type State } from "@/lib/history";
import { STATUS_LABEL } from "@/lib/leave";
import { rulesFor } from "@/lib/schedule";
import { cairoDate, countWorkingDays, fmtClock, fmtDate, fmtDays, fmtDuration, fmtMonth, fmtRange, fmtStamp, isMonth, TZ } from "@/lib/time";
import type { User } from "@/db/schema";
import { Person } from "@/components/Brand";
import { RequestDoc } from "@/components/DocUpload";
import { RequestFilters } from "@/components/RequestFilters";
import { SplitText } from "@/components/motion";
import { Trail } from "@/components/Trail";

const SHOWN = 100;
const sentStamp = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
const countBy = (list: Entry[], s: State) => list.filter((e) => e.state === s).length;

export default async function RequestsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireUser();
  if (!runsDesk(me)) redirect("/");
  const sp = await searchParams;
  const [people, s] = await Promise.all([allUsers(), getSettings()]);
  const byId = new Map(people.map((p) => [p.id, p]));
  const who = byId.get(Number(sp.user));
  const kind = typeof sp.type === "string" && Object.hasOwn(KINDS, sp.type) ? sp.type : "";
  const state = typeof sp.status === "string" && Object.hasOwn(STATES, sp.status) ? (sp.status as State) : "";
  const month = isMonth(sp.month) ? sp.month : "";

  const history = (await requestHistory(who?.id)).filter((e) => byId.has(e.userId));
  const monthOf = (e: Entry) => cairoDate(e.sentAt).slice(0, 7);
  const months = [...new Set([...history.map(monthOf), ...(month ? [month] : [])])].sort().reverse();
  // The numbers follow the type and month; the list also follows the status.
  const base = history.filter((e) => (!kind || e.kind === kind) && (!month || monthOf(e) === month));
  const matching = state ? base.filter((e) => e.state === state) : base;
  const list = who ? matching : matching.slice(0, SHOWN);
  const docs = await documentsFor(list.filter((e) => e.of === "leave").map((e) => e.row.id));

  const href = (over: { user?: number; status?: string }) => {
    const q = new URLSearchParams();
    const user = over.user ?? who?.id;
    if (user) q.set("user", String(user));
    if (kind) q.set("type", kind);
    const st = over.status ?? state;
    if (st) q.set("status", st);
    if (month) q.set("month", month);
    return `/requests${q.size ? `?${q}` : ""}`;
  };
  const perPerson = people
    .map((p) => ({ p, mine: base.filter((e) => e.userId === p.id) }))
    .filter(({ p, mine }) => p.active || mine.length)
    .sort((a, b) => b.mine.length - a.mine.length || a.p.name.localeCompare(b.p.name));

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">HR and admins only</span><SplitText text={who ? who.name : "Requests"} /></div>
        {who ? (
          <div className="row-wrap">
            <Link prefetch={false} href={`/attendance?user=${who.id}`} className="btn">Attendance</Link>
            {me.isAdmin ? <Link prefetch={false} href={`/people/${who.id}`} className="btn">Profile</Link> : null}
          </div>
        ) : null}
      </div>

      <RequestFilters filters={[
        { name: "user", label: "Employee", value: who ? String(who.id) : "", options: [{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: String(p.id), label: p.active ? p.name : `${p.name} (left)` }))] },
        { name: "type", label: "Type", value: kind, options: [{ value: "", label: "All types" }, ...Object.entries(KINDS).map(([value, label]) => ({ value, label }))] },
        { name: "status", label: "Status", value: state, options: [{ value: "", label: "Any status" }, ...Object.entries(STATES).map(([value, label]) => ({ value, label }))] },
        { name: "month", label: "Sent in", value: month, options: [{ value: "", label: "Any time" }, ...months.map((m) => ({ value: m, label: fmtMonth(m) }))] },
      ]} />

      <div className="team-kpis">
        {(Object.keys(STATES) as State[]).map((k) => {
          const n = countBy(base, k);
          return <Link prefetch={false} key={k} href={href({ status: state === k ? "" : k })} aria-current={state === k ? "true" : undefined} className={"kpi" + (k === "waiting" && n ? " hot" : "")}><b className="num">{n}</b><span>{STATES[k]}</span></Link>;
        })}
      </div>

      {!who ? (
        <section className="card block">
          <div className="block-head"><h2>By employee</h2><span className="muted">Pick a name to see everything they asked for</span></div>
          <div className="table-wrap stack-on-phone" style={{ border: 0 }}>
            <table>
              <thead><tr><th>Employee</th><th>Requests</th><th>Waiting</th><th>Approved</th><th>Declined</th><th>Cancelled</th><th>Last sent</th></tr></thead>
              <tbody>
                {perPerson.map(({ p, mine }) => (
                  <tr key={p.id}>
                    <td><Link prefetch={false} href={href({ user: p.id, status: "" })} transitionTypes={["nav-forward"]} className="req-who"><Person name={p.name} sub={p.active ? p.title ?? undefined : "Left"} small photo={avatarUrl(p)} /></Link></td>
                    <td data-label="Requests"><b>{mine.length}</b></td>
                    {(Object.keys(STATES) as State[]).map((k) => <td key={k} data-label={STATES[k]}>{countBy(mine, k) || <span className="zero">–</span>}</td>)}
                    <td data-label="Last sent">{mine[0] ? fmtStamp(mine[0].sentAt) : <span className="zero">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="stack">
        <div className="block-head"><h2>{who ? "All requests" : "Latest requests"}</h2><span className="muted">{matching.length > list.length ? `Latest ${list.length} of ${matching.length}. Pick an employee or a month to see the rest.` : `${list.length} · newest first`}</span></div>
        {list.length ? (
          <ul className="ledger">
            {list.map((e) => {
              const p = byId.get(e.userId)!;
              const doc = e.of === "leave" ? docs.get(e.row.id) : undefined;
              return (
                <li key={e.key} className={"lrow" + (who ? " solo" : "")}>
                  {who ? null : <Person name={p.name} sub={p.title ?? undefined} photo={avatarUrl(p)} />}
                  <div className="req-what">
                    <div className="req-line"><span className="tchip" data-t={e.kind}>{KINDS[e.kind]}</span>{what(e, (r) => countWorkingDays(r.startDate, r.endDate, r.half, rulesFor(s, p)))}</div>
                    {note(e) ? <p className="req-note" dir="auto">{note(e)}</p> : null}
                    <span className="sent">Sent {sentStamp(e.sentAt)}</span>
                  </div>
                  <div className="req-answer">
                    <span className={"pill " + STATE_CLASS[e.state]}>{e.of === "leave" ? STATUS_LABEL[e.row.status] : STATES[e.state]}</span>
                    {answer(e, byId)}
                    {doc && e.of === "leave" ? <RequestDoc id={e.row.id} doc={doc} canEdit={false} sick={e.kind === "sick"} /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <div className="empty"><strong>No requests here</strong>{kind || state || month ? "Nothing matches these filters." : `${who ? who.name.split(" ")[0] : "Nobody"} hasn't asked for anything yet.`}</div>}
      </section>
    </div>
  );
}

/** What it's for: the days, the time off the day, the punch times or who the letter is for. */
function what(e: Entry, daysOf: (r: { startDate: string; endDate: string; half: boolean }) => number) {
  if (e.of === "leave") return <><span className="req-dates">{fmtRange(e.row.startDate, e.row.endDate)}</span><span className="req-days">{fmtDays(daysOf(e.row))}</span></>;
  if (e.of === "early") return <><span className="req-dates">{fmtDate(e.row.workDate)}</span><span className="req-days">{fmtDuration(e.row.minutes)}</span></>;
  if (e.of === "fix") {
    const times = [e.row.inTime ? `in ${fmtClock(e.row.inTime)}` : "", e.row.outTime ? `out ${fmtClock(e.row.outTime)}` : ""].filter(Boolean).join(", ");
    return <><span className="req-dates">{fmtDate(e.row.workDate)}</span>{times ? <span className="req-days">{times}</span> : null}</>;
  }
  return <span className="req-dates" dir="auto">{e.row.addressedTo ? `For ${e.row.addressedTo}` : "To whom it may concern"}</span>;
}

const note = (e: Entry) => (e.of === "fix" ? e.row.reason : e.row.note);

/** Who answered, when, and what they wrote. */
function answer(e: Entry, people: Map<number, User>) {
  if (e.of === "leave") {
    return <>
      <Trail r={e.row} people={people} />
      {e.row.cancelledAt ? <span className="trail muted">Cancelled · {fmtStamp(e.row.cancelledAt)}</span> : null}
    </>;
  }
  const lines: string[] = [];
  const verb = e.state === "declined" ? "Declined" : "Approved";
  if (e.of === "early") {
    if (e.state === "waiting") lines.push("Waiting for the CEO");
    else if (e.row.decidedAt) lines.push(`${verb} by the CEO · ${fmtStamp(e.row.decidedAt)}`);
    if (e.row.cancelledAt) lines.push(`Cancelled · ${fmtStamp(e.row.cancelledAt)}`);
  } else {
    if (e.state === "waiting") lines.push("Waiting for HR");
    else if (e.row.decidedAt) lines.push(`${verb} by ${(e.row.decidedBy != null ? people.get(e.row.decidedBy)?.name : undefined) ?? "HR"} · ${fmtStamp(e.row.decidedAt)}`);
    if (e.row.comment) lines.push(`“${e.row.comment}”`);
  }
  return lines.length ? <div className="trail muted" dir="auto">{lines.map((l) => <span key={l}>{l}</span>)}</div> : null;
}
