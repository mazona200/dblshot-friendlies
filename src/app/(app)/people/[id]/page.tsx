import { teamsOf } from "@/lib/teams";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireUser, roleLabel } from "@/lib/auth";
import { adjustmentsFor, allUsers, balanceFor, fullDaysFrom, getSettings, internLeaveFrom, opensLater, requestsFor, SENIOR_DAYS, usageFor, yearlyDays } from "@/lib/data";
import { resetPassword, updatePerson } from "@/app/actions";
import { ActionForm, Submit } from "@/components/forms";
import { Avatar } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { cairoDate, fmtDate, fmtDays, fmtN, fmtRange, WEEKDAYS } from "@/lib/time";
import { PLAN_OPTIONS, planFor, planValue, rulesFor } from "@/lib/schedule";
import { LEAVE_TYPES, STATUS_CLASS, STATUS_LABEL, leaveTypeOf } from "@/lib/leave";
import { CcSelect, ManagerSelect, routeText, TeamsList } from "../shared";
import { DeletePerson } from "@/components/DeletePerson";

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireUser();
  if (!me.isAdmin) redirect("/");
  const id = Number((await params).id);
  const [people, s] = await Promise.all([allUsers(), getSettings()]);
  const p = people.find((x) => x.id === id);
  if (!p) notFound();
  const active = people.filter((x) => x.active);
  const byId = new Map(people.map((x) => [x.id, x]));
  const year = cairoDate().slice(0, 4);
  const [reqs, adj] = await Promise.all([requestsFor(p.id), adjustmentsFor(p.id)]);
  const bal = balanceFor(p, reqs, s, adj, Number(year));
  const usage = usageFor(reqs, rulesFor(s, p), year);
  const reports = people.filter((x) => x.managerId === p.id && x.active);
  const recent = reqs.filter((r) => r.status !== "cancelled").slice(0, 5);
  const self = p.id === me.id;
  const today = cairoDate();
  const full = fullDaysFrom(p);
  const later = opensLater(p, s, adj, today);
  const internFrom = p.isIntern ? internLeaveFrom(p) : null;
  const over50 = !!p.birthday && `${Number(p.birthday.slice(0, 4)) + 50}${p.birthday.slice(4)}` < today;
  const leaveHint = [
    p.isIntern && typeof p.annualDays !== "number" && (!internFrom || internFrom > today)
      ? internFrom
        ? `Intern: no annual leave until 6 months of service (Egyptian labour law). Starts on ${fmtDate(internFrom, { weekday: undefined, year: "numeric" })}.`
        : "Intern: no annual leave until 6 months of service (Egyptian labour law). Add their start date so it can start on time."
      : typeof p.annualDays === "number"
      ? `Fixed at ${fmtN(p.annualDays)} days a year (override). Clear it to use the automatic rules.`
      : p.startDate
        ? full && full > today
          ? `${fmtN(yearlyDays(p, s, Number(year), today))} days for ${year} at the first-year rate (${fmtN(s.firstYearDays)} a year). The ${fmtN(s.annualDays)}-day rate starts on ${fmtDate(full, { weekday: undefined, year: "numeric" })}.`
          : `${fmtN(yearlyDays(p, s, Number(year), today))} days earned for ${year} (more than a year at Dblshot).`
        : `No start date yet, so the company default of ${fmtN(s.annualDays)} days applies. Add their start date to apply the ${fmtN(s.firstYearDays)}-day first year.`,
    bal.carried > 0 ? `${fmtN(bal.carried)} unused days carried over from last year (they don't expire).` : "",
    over50 && !(typeof p.annualDays === "number" && p.annualDays >= SENIOR_DAYS) ? `⚠️ Over 50 by their birthday: the law gives ${SENIOR_DAYS} days a year. Enter ${SENIOR_DAYS} in “Yearly annual days”.` : "",
    bal.carried < 0 ? `${fmtN(-bal.carried)} overdrawn days carried in as a deduction.` : "",
    later ? `${fmtN(later.days)} more days open on ${fmtDate(later.date, { weekday: undefined })}.` : "",
    `This year's total: ${fmtN(bal.allowance)} days.`,
  ].filter(Boolean).join(" ");

  return (
    <div className="stack-lg person-page">
      <Link prefetch={false} href="/people" transitionTypes={["nav-back"]} className="back-link">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        People
      </Link>

      <div className="person-hero">
        <Avatar name={p.name} photo={avatarUrl(p)} className="xl" />
        <div className="ph-text">
          <h1>{p.name}</h1>
          <p className="muted">{p.title ? `${p.title} · ` : ""}{p.email ?? `@${p.username}`}</p>
          <div className="row-wrap" style={{ gap: 6 }}>
            <span className={"role" + (roleLabel(p) === "Team" ? " team" : roleLabel(p) === "Intern" ? " intern" : "")}>{roleLabel(p)}</span>
            {p.isAdmin && (p.isCeo || p.isHr) ? <span className="role">Admin</span> : null}
            {teamsOf(p).map((t) => <span key={t} className="pill s-info">{t}</span>)}
            {!p.active ? <span className="pill s-withdrawn">Deactivated</span> : null}
            {p.mustChangePassword ? <span className="pill s-pending">Hasn&apos;t logged in yet</span> : null}
            {p.startDate ? <span className="pill s-info">Since {fmtDate(p.startDate, { weekday: undefined, year: "numeric" })}</span> : null}
          </div>
        </div>
      </div>

      <div className="person-stats">
        <div><b className="num">{fmtN(bal.left)}</b><span>days left in {year}</span></div>
        <div><b className="num">{fmtN(bal.used)}</b><span>annual + casual used</span></div>
        <div><b className="num">{fmtN(usage.sick)}</b><span>sick days</span></div>
        <div><b className="num">{usage.pending}</b><span>waiting for approval</span></div>
      </div>

      <div className="person-grid">
        <ActionForm action={updatePerson} className="card block person-form">
          <input type="hidden" name="id" value={p.id} />
          <TeamsList people={people} />
          <section>
            <h2>Profile</h2>
            <div className="grid2">
              <label className="field"><span>Name</span><input type="text" name="name" defaultValue={p.name} required /></label>
              <label className="field"><span>Job title</span><input type="text" name="title" defaultValue={p.title ?? ""} /></label>
            </div>
            <label className="field"><span>Work email</span><input type="email" name="email" defaultValue={p.email ?? ""} required placeholder="name@dblshot.co" autoCapitalize="none" spellCheck={false} /></label>
          </section>
          <section>
            <h2>Team and approvals</h2>
            <div className="grid2">
              <label className="field"><span>Main team</span><input type="text" name="team" defaultValue={p.team ?? ""} list="teams" placeholder="e.g. Software" /></label>
              <label className="field"><span>Manager (first approval)</span><ManagerSelect people={active} value={p.managerId} self={p.id} /></label>
            </div>
            <label className="field"><span>Also in teams <span className="opt">(optional, separate with commas)</span></span><input type="text" name="extraTeams" defaultValue={(p.extraTeams ?? []).join(", ")} placeholder="e.g. Performance, Human Resources" /></label>
            <label className="field"><span>Also tell <span className="opt">(FYI only, can&apos;t approve)</span></span><CcSelect people={active} value={p.ccId} self={p.id} /></label>
            <p className="hint">Requests go: <b>{routeText(p, byId)}</b>.{reports.length ? ` Approves requests for ${reports.map((r) => r.name.split(" ")[0]).join(", ")}.` : ""}</p>
          </section>
          <section>
            <h2>Leave</h2>
            <div className="grid2">
              <label className="field"><span>Started at Dblshot</span><input type="date" name="startDate" defaultValue={p.startDate ?? ""} /></label>
              <label className="field"><span>Birthday <span className="opt">(optional)</span></span><input type="date" name="birthday" defaultValue={p.birthday ?? ""} /></label>
              <label className="field"><span>Yearly annual days <span className="opt">(only to override)</span></span><input type="number" name="annualDays" min={0} max={60} step={0.5} defaultValue={p.annualDays ?? ""} placeholder="Automatic" /></label>
            </div>
            <p className="hint">{leaveHint}</p>
            <p className="hint">By law (14/2025, art. 124), enter 30 for someone over 50 or with 10 years of work across all employers, and 45 for someone with a disability or dwarfism.</p>
          </section>
          <section>
            <h2>Work week</h2>
            <div className="week-plan">
              {[0, 1, 2, 3, 4, 5, 6].filter((d) => !s.weekend.includes(d)).map((d) => (
                <label key={d} className="field"><span>{WEEKDAYS[d]}</span>
                  {/* 2024-01-07 is a Sunday, so +d gives that weekday. */}
                  <select name={`plan-${d}`} defaultValue={planValue(planFor(p, `2024-01-${String(7 + d).padStart(2, "0")}`))}>
                    {PLAN_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <p className="hint">Days off don&apos;t count as missing or as leave. Home days need no WFH request and skip the office check. Half days expect half the hours.</p>
          </section>
          <section>
            <h2>Access</h2>
            <div className="toggles">
              <label className="toggle"><input type="checkbox" name="isCeo" defaultChecked={p.isCeo} /><span><b>CEO</b><small>Gives final approval</small></span></label>
              <label className="toggle"><input type="checkbox" name="isHr" defaultChecked={p.isHr} /><span><b>HR</b><small>Sees everyone&apos;s private data</small></span></label>
              <label className="toggle"><input type="checkbox" name="isOwner" defaultChecked={p.isOwner} /><span><b>Owner</b><small>Sees everything, never punches in</small></span></label>
              <label className="toggle"><input type="checkbox" name="isIntern" defaultChecked={p.isIntern} /><span><b>Intern</b><small>Annual leave only after 6 months, per Egyptian law</small></span></label>
              <label className="toggle"><input type="checkbox" name="noAttendance" defaultChecked={p.noAttendance} /><span><b>No attendance</b><small>Doesn&apos;t punch in, not counted (e.g. freelancers)</small></span></label>
              <label className="toggle"><input type="checkbox" name="isAdmin" defaultChecked={p.isAdmin} disabled={self} /><span><b>Admin</b><small>Adds people and edits settings</small></span></label>
              <label className="toggle"><input type="checkbox" name="active" defaultChecked={p.active} disabled={self} /><span><b>Active</b><small>Turn off to block their login</small></span></label>
            </div>
            {self ? (
              <>
                <input type="hidden" name="isAdmin" value="on" />
                <input type="hidden" name="active" value="on" />
                <p className="hint">You can&apos;t remove your own admin access or deactivate yourself.</p>
              </>
            ) : null}
          </section>
          <div className="form-foot"><Submit className="btn ok" pendingText="Saving…">Save changes</Submit></div>
        </ActionForm>

        <div className="stack">
          <div className="card block">
            <h2>Shortcuts</h2>
            <div className="shortcut-list">
              <Link prefetch={false} href={`/attendance?user=${p.id}`} transitionTypes={["nav-forward"]}>Attendance this month <span aria-hidden="true">→</span></Link>
              <Link prefetch={false} href="/payroll" transitionTypes={["nav-forward"]}>Leek wa el 3aleek <span aria-hidden="true">→</span></Link>
              <Link prefetch={false} href={`/requests?user=${p.id}`} transitionTypes={["nav-forward"]}>All requests <span aria-hidden="true">→</span></Link>
            </div>
          </div>
          <div className="card block">
            <h2>Recent requests</h2>
            {recent.length ? (
              <ul className="mini-reqs">
                {recent.map((r) => (
                  <li key={r.id}>
                    <span className="tchip" data-t={leaveTypeOf(r.type)}>{LEAVE_TYPES[leaveTypeOf(r.type)].label}</span>
                    <span>{fmtRange(r.startDate, r.endDate)} · {fmtDays(r.days)}</span>
                    <span className={"pill " + STATUS_CLASS[r.status]}>{STATUS_LABEL[r.status]}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">No requests yet.</p>}
          </div>
          <ActionForm action={resetPassword} className="card block">
            <input type="hidden" name="id" value={p.id} />
            <h2>Password</h2>
            <p className="muted">Makes a new temporary password and signs {self ? "you" : p.name.split(" ")[0]} out on every device.</p>
            <div><Submit className="btn" pendingText="Resetting…">Reset password</Submit></div>
          </ActionForm>
          {!self ? <DeletePerson id={p.id} name={p.name} /> : null}
        </div>
      </div>
    </div>
  );
}
