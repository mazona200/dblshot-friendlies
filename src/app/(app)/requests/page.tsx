import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, roleLabel, tracksAttendance } from "@/lib/auth";
import { adjustmentsFor, allUsers, balanceFor, getSettings } from "@/lib/data";
import { runsDesk } from "@/lib/desk";
import { avatarUrl, documentsFor } from "@/lib/files";
import { KINDS, requestHistory, STATES, type Entry, type State } from "@/lib/history";
import { isPending, STATUS_LABEL } from "@/lib/leave";
import { rulesFor } from "@/lib/schedule";
import { addDays, cairoDate, countWorkingDays, fmtClock, fmtDate, fmtDays, fmtDuration, fmtMonth, fmtN, fmtRange, fmtStamp, isMonth, isWorkingDay, TZ, type DayRules } from "@/lib/time";
import type { User } from "@/db/schema";
import { Avatar, Person } from "@/components/Brand";
import { RequestDoc } from "@/components/DocUpload";
import { RequestFilters } from "@/components/RequestFilters";
import { SplitText } from "@/components/motion";
import { YearStrip, type Mark } from "@/components/YearStrip";

const SHOWN = 100;
const part = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, ...o }).format(d);
const sentDay = (d: Date) => part(d, { day: "numeric", month: "short", year: "numeric" });
const sentTime = (d: Date) => part(d, { weekday: "short", hour: "2-digit", minute: "2-digit" });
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

  const asked = perPerson.filter((x) => x.mine.length);
  const quiet = perPerson.filter((x) => !x.mine.length);
  const rules = who ? rulesFor(s, who) : s;
  const today = cairoDate();
  const leaveRows = history.flatMap((e) => (e.of === "leave" ? [e.row] : []));
  const left = who && tracksAttendance(who) ? balanceFor(who, leaveRows, s, await adjustmentsFor(who.id), Number(today.slice(0, 4))).left : null;

  return (
    <div className="stack-lg">
      <div className="view-head">
        {who ? (
          <div className="rq-who">
            <Avatar name={who.name} photo={avatarUrl(who)} className="rq-photo" />
            <div className="titles">
              <SplitText text={who.name} />
              <div className="rq-facts">
                <span>{who.title ?? roleLabel(who)}{who.active ? "" : " · left"}</span>
                {left != null ? <span className={"rq-left" + (left <= 0 ? " none" : "")}>Annual days left <b>{fmtN(left)}</b></span> : null}
              </div>
            </div>
          </div>
        ) : <div className="titles"><span className="label">HR and admins only</span><SplitText text="Requests" /></div>}
        {who ? (
          <div className="row-wrap">
            <Link prefetch={false} href="/requests" className="btn">Everyone</Link>
            <Link prefetch={false} href={`/attendance?user=${who.id}`} className="btn">Attendance</Link>
            {me.isAdmin ? <Link prefetch={false} href={`/people/${who.id}`} className="btn">Profile</Link> : null}
          </div>
        ) : null}
      </div>

      {who ? <YearStrip key={who.id} name={who.name} today={today} weekend={rules.weekend} marks={marksOf(history, rules, s.holidays)} /> : null}

      <div className="rq-bar">
        <nav className="rq-tabs" aria-label="Filter by status">
          <Link prefetch={false} scroll={false} href={href({ status: "" })} aria-current={state ? undefined : "true"}>All <b>{base.length}</b></Link>
          {(Object.keys(STATES) as State[]).map((k) => (
            <Link prefetch={false} scroll={false} key={k} data-s={k} href={href({ status: k })} aria-current={state === k ? "true" : undefined}>{STATES[k]} <b>{countBy(base, k)}</b></Link>
          ))}
        </nav>
        <RequestFilters keep={state ? { status: state } : {}} filters={[
          { name: "user", label: "Employee", value: who ? String(who.id) : "", options: [{ value: "", label: "Everyone" }, ...people.map((p) => ({ value: String(p.id), label: p.active ? p.name : `${p.name} (left)` }))] },
          { name: "type", label: "Type", value: kind, options: [{ value: "", label: "All types" }, ...Object.entries(KINDS).map(([value, label]) => ({ value, label }))] },
          { name: "month", label: "Sent in", value: month, options: [{ value: "", label: "Any time" }, ...months.map((m) => ({ value: m, label: fmtMonth(m) }))] },
        ]} />
      </div>

      {!who && !state ? (
        <section className="stack">
          <div className="rq-head"><h2>By employee</h2><p className="muted">Pick a name to see their year and everything they asked for.</p></div>
          {asked.length ? (
            <ul className="rq-people">
              {asked.map(({ p, mine }) => (
                <li key={p.id}>
                  <Link prefetch={false} href={href({ user: p.id, status: "" })} transitionTypes={["nav-forward"]}>
                    <Person name={p.name} sub={p.active ? p.title ?? undefined : "Left"} photo={avatarUrl(p)} />
                    <span className="rq-total"><b>{mine.length}</b> {mine.length === 1 ? "request" : "requests"}</span>
                    <span className="rq-counts">
                      {(Object.keys(STATES) as State[]).map((k) => (countBy(mine, k) ? <span key={k} data-s={k}><b>{countBy(mine, k)}</b> {STATES[k].toLowerCase()}</span> : null))}
                    </span>
                    <span className="rq-last"><small>Last request</small><b>{KINDS[mine[0].kind]}</b> · {fmtStamp(mine[0].sentAt)}</span>
                    <span className="rq-go" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {quiet.length ? (
            <div className="rq-quiet">
              <span className="muted">{kind || month ? "None matching these filters" : "No requests yet"}</span>
              <div>{quiet.map(({ p }) => <Link prefetch={false} key={p.id} href={href({ user: p.id, status: "" })} transitionTypes={["nav-forward"]}><Avatar name={p.name} photo={avatarUrl(p)} className="sm" />{p.name}</Link>)}</div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="stack">
        <div className="block-head"><h2>{who ? "All requests" : "Latest requests"}</h2><span className="muted">{matching.length > list.length ? `Latest ${list.length} of ${matching.length}. Pick an employee or a month to see the rest.` : `${list.length} · newest first`}</span></div>
        {list.length ? (
          <table className={"rq-table" + (who ? "" : " all")}>
            <thead><tr>{who ? null : <th>Employee</th>}<th>Requested</th><th>Type</th><th>Period</th><th>Duration</th><th>Answered by</th><th>Status</th></tr></thead>
            <tbody>
              {list.map((e) => {
                const p = byId.get(e.userId)!;
                const doc = e.of === "leave" ? docs.get(e.row.id) : undefined;
                const steps = stepsOf(e, byId);
                const w = what(e, rulesFor(s, p));
                return (
                  <tr key={e.key}>
                    {who ? null : <td className="wide"><Link prefetch={false} href={href({ user: p.id, status: "" })} className="req-who"><Person name={p.name} small photo={avatarUrl(p)} /></Link></td>}
                    <td data-label="Requested">{sentDay(e.sentAt)}<small>{sentTime(e.sentAt)}</small></td>
                    <td data-label="Type"><span className="rq-type" data-t={e.kind}>{KINDS[e.kind]}</span></td>
                    <td data-label={e.of === "letter" ? "For" : "Period"} className="rq-period">
                      <b dir="auto">{w.period}</b>
                      {note(e) ? <small dir="auto">{note(e)}</small> : null}
                      {doc && e.of === "leave" ? <RequestDoc id={e.row.id} doc={doc} canEdit={false} sick={e.kind === "sick"} /> : null}
                    </td>
                    <td data-label="Duration"><b>{w.amount}</b></td>
                    <td data-label="Answered by" className="rq-by">
                      {steps.map((x, i) => <div key={i}>{x.name ? <b>{x.name}</b> : null}<small>{x.detail}</small>{x.comment ? <small dir="auto">“{x.comment}”</small> : null}</div>)}
                      {steps.length ? null : <span className="zero">–</span>}
                    </td>
                    <td data-label="Status"><span className="rq-status" data-s={e.state}>{e.of === "leave" ? STATUS_LABEL[e.row.status] : STATES[e.state]}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div className="empty"><strong>No requests here</strong>{kind || state || month ? "Nothing matches these filters." : `${who ? who.name.split(" ")[0] : "Nobody"} hasn't asked for anything yet.`}</div>}
      </section>
    </div>
  );
}

/** What it's for (the days, or who the letter is for) and how much of it. */
function what(e: Entry, rules: DayRules): { period: string; amount: string } {
  if (e.of === "leave") return { period: fmtRange(e.row.startDate, e.row.endDate), amount: e.row.half ? "Half day" : fmtDays(countWorkingDays(e.row.startDate, e.row.endDate, false, rules)) };
  if (e.of === "early") return { period: fmtDate(e.row.workDate), amount: fmtDuration(e.row.minutes) };
  if (e.of === "fix") {
    const times = [e.row.inTime ? `In ${fmtClock(e.row.inTime)}` : "", e.row.outTime ? `Out ${fmtClock(e.row.outTime)}` : ""].filter(Boolean).join(", ");
    return { period: fmtDate(e.row.workDate), amount: times || "–" };
  }
  return { period: e.row.addressedTo ?? "To whom it may concern", amount: "–" };
}

const note = (e: Entry) => (e.of === "fix" ? e.row.reason : e.row.note);

type Step = { name?: string; detail: string; comment?: string | null };
/** Who answered, when, what they wrote, and who it's still waiting on. */
function stepsOf(e: Entry, people: Map<number, User>): Step[] {
  const name = (id: number | null, fallback: string) => (id != null ? people.get(id)?.name : undefined) ?? fallback;
  const verb = (declined: boolean) => (declined ? "Declined" : "Approved");
  const out: Step[] = [];
  if (e.of === "leave") {
    const r = e.row;
    if (r.managerAction) out.push({ name: name(r.managerId, "Manager"), detail: `${verb(r.managerAction !== "approved")} as manager · ${fmtStamp(r.managerAt)}`, comment: r.managerComment });
    if (r.ceoAction && r.ceoComment !== "Own request") out.push({ name: name(r.ceoId, "CEO"), detail: `${verb(r.ceoAction !== "approved")} as CEO · ${fmtStamp(r.ceoAt)}`, comment: r.ceoComment });
    if (r.status === "pending_manager") out.push({ detail: `Waiting for ${name(r.managerId, "the manager")}` });
    if (r.status === "pending_ceo") out.push({ detail: "Waiting for the CEO" });
    if (r.cancelledAt) out.push({ detail: `Cancelled · ${fmtStamp(r.cancelledAt)}` });
  } else if (e.of === "early") {
    if (e.state === "waiting") out.push({ detail: "Waiting for the CEO" });
    else if (e.row.decidedAt) out.push({ name: "CEO", detail: `${verb(e.state === "declined")} · ${fmtStamp(e.row.decidedAt)}` });
    if (e.row.cancelledAt) out.push({ detail: `Cancelled · ${fmtStamp(e.row.cancelledAt)}` });
  } else if (e.state === "waiting") out.push({ detail: "Waiting for HR" });
  else if (e.row.decidedAt) out.push({ name: name(e.row.decidedBy, "HR"), detail: `${verb(e.state === "declined")} · ${fmtStamp(e.row.decidedAt)}`, comment: e.row.comment });
  return out;
}

/** The dots on the year: approved and waiting requests on working days, plus public holidays. */
function marksOf(history: Entry[], rules: DayRules, holidays: { date: string; name: string }[]): Mark[] {
  const out: Mark[] = holidays.map((h) => ({ date: h.date, tone: "holiday", size: 1, title: h.name || "Public holiday", amount: "1 day", from: h.date, to: h.date, status: "Day off" }));
  for (const e of history) {
    if (e.state !== "approved" && e.state !== "waiting") continue;
    const title = KINDS[e.kind], { amount } = what(e, rules);
    if (e.of === "early") out.push({ date: e.row.workDate, tone: e.state === "waiting" ? "wait" : "hours", size: 0, title, amount, from: e.row.workDate, to: e.row.workDate, status: STATES[e.state] });
    if (e.of !== "leave") continue;
    const { startDate: from, endDate: to, half, status } = e.row;
    const base = { tone: isPending(status) ? "wait" : e.kind === "wfh" ? "wfh" : "off", size: half ? 0.5 : 1, title, amount, from, to, status: STATUS_LABEL[status] } as const;
    for (let d = from, n = 0; d <= to && n < 400; d = addDays(d, 1), n++) if (isWorkingDay(d, rules)) out.push({ date: d, ...base });
  }
  return out;
}
