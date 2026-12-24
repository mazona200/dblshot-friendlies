import Link from "next/link";
import { SplitText } from "@/components/motion";
import { requireUser, seesEveryone, tracksAttendance } from "@/lib/auth";
import { allTeams, teamsOf } from "@/lib/teams";
import { redirect } from "next/navigation";
import { activeUsers, buildDays, getSettings, punchesFor, punchesInRange, punchMinutes, requestsFor, requestsInRange, lateBy, PLACE_LABEL } from "@/lib/data";
import { cairoDate, cairoTime, cairoTime24, fmtClock, fmtDate, fmtDuration, fmtHours, fmtMonth, isMonth, isRealDay, isWorkingDay, periodBounds, periodOf, fmtPeriod, shiftMonth } from "@/lib/time";
import { LEAVE_TYPES, leaveTypeOf } from "@/lib/leave";
import { Person } from "@/components/Brand";
import { FixPunch } from "@/components/FixPunch";
import { AskFix, DecideFix } from "@/components/PunchFix";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { avatarUrl } from "@/lib/files";
import { expectedMinutes, summarizeMonth, todayStatus } from "@/lib/attendance";
import { LateChart, MonthCard, TodayCard } from "@/components/AttendanceSummary";
import { AttendanceFilter } from "@/components/AttendanceFilter";
import { earlyLeavesInRange, excusesOf } from "@/lib/social";
import { EarlyLeaveCard } from "@/components/EarlyLeave";
import { MonthGrid } from "@/components/MonthGrid";
import { ActivityCard, CalIcon, DayStrip } from "@/components/Overview";
import { activityFrom } from "@/lib/activity";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ month?: string; user?: string; team?: string; day?: string }> }) {
  const [me, sp, s, active] = await Promise.all([requireUser(), searchParams, getSettings(), activeUsers()]);
  const today = cairoDate();
  const month = isMonth(sp.month) ? sp.month : periodOf(today);
  const everyone = seesEveryone(me);
  const meTracked = tracksAttendance(me);
  // The owner and "no attendance" people never punch in, so they aren't listed.
  const people = active.filter(tracksAttendance);
  if (!meTracked && !everyone) redirect("/");
  // Private: only you, HR, the CEO and admins. Managers do not see their team's attendance.
  const visible = people.filter((p) => p.id === me.id || everyone);
  // People who can see others land on "Everyone"; picking one person shows only them.
  const targetId = Number(sp.user) || me.id;
  const picked = visible.find((p) => p.id === targetId);
  const showAll = everyone && (sp.user === "all" || !sp.user || (!picked && !meTracked));
  const target = picked ?? me;
  const teamNames = allTeams(visible);
  const teamFilter = showAll && sp.team && (sp.team === "none" || teamNames.includes(sp.team)) ? sp.team : null;
  const inScope = visible.filter((p) => !teamFilter || (teamFilter === "none" ? !teamsOf(p).length : teamsOf(p).includes(teamFilter)));
  // Only HR fixes punches, and never their own.
  const isHr = me.isHr;
  const canFix = isHr && target.id !== me.id;

  const { from, to } = periodBounds(month);
  const db = await getDb();
  const [punches, leaves, myFixes, queue, everyoneData, early] = await Promise.all([
    punchesFor(target.id, from, to),
    requestsFor(target.id),
    db.select().from(schema.punchFixes).where(and(eq(schema.punchFixes.userId, target.id), gte(schema.punchFixes.workDate, from), lte(schema.punchFixes.workDate, to))),
    isHr ? db.select().from(schema.punchFixes).where(eq(schema.punchFixes.status, "pending")).orderBy(asc(schema.punchFixes.createdAt)) : Promise.resolve([]),
    showAll ? Promise.all([
      punchesInRange(today, today), requestsInRange(today, today, ["approved"]),
      punchesInRange(from, to), requestsInRange(from, to, ["approved"]),
    ]) : null,
    earlyLeavesInRange(from, to, true),
  ]);
  const excuses = (userId: number) => excusesOf(early.filter((e) => e.userId === userId));
  const earlyOf = (userId: number) => excuses(userId).early;
  const fixFor = (d: string) => myFixes.filter((f) => f.workDate === d).at(-1);
  const byId = new Map(people.map((p) => [p.id, p]));
  const days = buildDays(month, punches, leaves, s, target, excuses(target.id).late);
  const overtimeOf = (d: (typeof days)[number]) => {
    if (!d.minutes || d.date === today) return 0;
    if (!d.working) return d.minutes;
    return Math.max(0, d.minutes - expectedMinutes(d, s));
  };
  const joined = cairoDate(target.createdAt);
  const summary = summarizeMonth(days, s, today, joined, earlyOf(target.id));
  const isThisMonth = month === periodOf(today);
  // The day picked in the strip: from the link, else today (or the period's last day when looking back).
  const day = isRealDay(sp.day) && sp.day >= from && sp.day <= to ? sp.day : isThisMonth ? today : to;
  const results = activityFrom(days.filter((d) => d.date === day), s).reverse();
  const dayHref = (d: string) => `/attendance?month=${periodOf(d)}&day=${d}${everyone ? `&user=${target.id}` : ""}`;
  const todayInfo = isThisMonth ? todayStatus(days.find((d) => d.date === today), s) : null;

  // Today board for people who can see others
  let board: { id: number; name: string; title: string | null; status: string; cls: string; detail: string }[] = [];
  let roster: { p: (typeof people)[number]; m: ReturnType<typeof summarizeMonth> }[] = [];
  if (everyoneData) {
    const [tp, tl, mp, ml] = everyoneData;
    roster = inScope.map((p) => ({ p, m: summarizeMonth(buildDays(month, mp.filter((x) => x.userId === p.id), ml.filter((x) => x.userId === p.id), s, p, excuses(p.id).late), s, today, cairoDate(p.createdAt), earlyOf(p.id)) }));
    board = inScope.map((p) => {
      const ps = tp.filter((x) => x.userId === p.id);
      const lv = tl.find((x) => x.userId === p.id);
      const open = ps.find((x) => !x.outAt);
      if (open) return { id: p.id, name: p.name, title: p.title, status: lv?.type === "wfh" || open.inPlace === "home" ? "From home" : "In", cls: "s-approved", detail: `since ${cairoTime(open.inAt)}${lateBy(ps[0].inAt, s, p) ? ` · late ${fmtDuration(lateBy(ps[0].inAt, s, p))}` : ""}` };
      if (ps.length) return { id: p.id, name: p.name, title: p.title, status: "Left", cls: "s-withdrawn", detail: `${fmtHours(ps.reduce((a, x) => a + punchMinutes(x), 0))} worked` };
      if (lv) return { id: p.id, name: p.name, title: p.title, status: lv.type === "wfh" ? "WFH, not in yet" : "Off", cls: lv.type === "wfh" ? "s-pending" : "s-info", detail: LEAVE_TYPES[leaveTypeOf(lv.type)].label };
      return { id: p.id, name: p.name, title: p.title, status: "Not in", cls: "s-pending", detail: "" };
    });
  }

  const fixCell = (d: (typeof days)[number]) => {
    if (target.id !== me.id || !d.working || d.date > today) return null;
    const f = fixFor(d.date);
    if (f) return <span className={"pill " + (f.status === "pending" ? "s-pending" : f.status === "approved" ? "s-approved" : "s-rejected")}>{f.status === "pending" ? "Fix requested" : f.status === "approved" ? "Fixed" : "Fix declined"}</span>;
    const isToday = d.date === today;
    // Any day with punches can have a wrong time. A day with no punches needs fixing once it has started.
    const missingOut = isToday ? undefined : d.punches.find((p) => !p.outAt);
    const noRecord = !d.punches.length && !(d.leave && d.leave.type !== "wfh") && (!isToday || cairoTime24(new Date()) > s.workStart);
    if (!d.punches.length && !noRecord) return null;
    return <AskFix date={d.date} punchId={missingOut?.id} needIn={!d.punches.length} />;
  };

  const q = (m: string, u: number | "all" = showAll ? "all" : target.id, team: string | null = teamFilter) =>
    `/attendance?month=${m}${everyone ? `&user=${u}` : ""}${u === "all" && team ? `&team=${encodeURIComponent(team)}` : ""}`;
  const counts = { in: board.filter((b) => b.status === "In").length, home: board.filter((b) => b.status === "From home").length, left: board.filter((b) => b.status === "Left").length, off: board.filter((b) => b.cls === "s-info").length, out: board.filter((b) => b.status === "Not in" || b.status === "WFH, not in yet").length };
  const weekday = (d: string) => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles">
          <span className="label">{showAll ? "Everyone's attendance" : target.id === me.id ? "View your attendance details" : "Attendance history"}</span>
          <SplitText text={showAll ? (teamFilter ? (teamFilter === "none" ? "No team" : teamFilter) : "Everyone") : target.id === me.id ? "Attendance history" : target.name} />
        </div>
        <div className="month-step">
          <Link prefetch={false} className="btn" href={q(shiftMonth(month, -1))} aria-label="Previous period">‹</Link>
          <strong>{fmtPeriod(month)}</strong>
          <Link prefetch={false} className="btn" href={q(shiftMonth(month, 1))} aria-label="Next period">›</Link>
        </div>
      </div>

      {everyone ? (
        <div className="att-bar">
          <AttendanceFilter value={showAll ? "all" : String(target.id)} meId={meTracked ? me.id : null} month={month} people={visible.map((p) => ({ id: p.id, name: p.name, team: p.team }))} />
          {showAll && teamNames.length ? (
            <div className="seg att-teams" role="group" aria-label="Team">
              <Link prefetch={false} href={q(month, "all", null)} aria-current={!teamFilter ? "true" : undefined}>All teams</Link>
              {teamNames.map((t) => <Link prefetch={false} key={t} href={q(month, "all", t)} aria-current={teamFilter === t ? "true" : undefined}>{t}</Link>)}
              {visible.some((p) => !teamsOf(p).length) ? <Link prefetch={false} href={q(month, "all", "none")} aria-current={teamFilter === "none" ? "true" : undefined}>No team</Link> : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {showAll && queue.length ? (
        <div className="stack">
          <div className="block-head"><h2>Punch fixes to review</h2><span className="count">{queue.length}</span></div>
          <ul className="ledger">
            {queue.map((f) => (
              <li key={f.id} className="lrow hot">
                <Person name={byId.get(f.userId)?.name ?? "Unknown"} sub={byId.get(f.userId)?.title ?? undefined} photo={byId.get(f.userId) ? avatarUrl(byId.get(f.userId)!) : null} />
                <div style={{ display: "grid", gap: 6 }}>
                  <span className="req-dates">{fmtDate(f.workDate, { weekday: "long" })}</span>
                  <span>{[f.inTime && `Arrived ${f.inTime}`, f.outTime && `Left ${f.outTime}`].filter(Boolean).join(" · ")}</span>
                  <p className="req-note">“{f.reason}”</p>
                  <Link prefetch={false} href={q(periodOf(f.workDate), f.userId)} className="btn link" style={{ justifySelf: "start" }}>See their month</Link>
                </div>
                <DecideFix id={f.id} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {showAll ? (
        <>
          {isThisMonth ? (
            <div className="card block">
              <div className="block-head"><h2>Today</h2><span className="muted">{fmtDate(today, { weekday: "long" })}</span></div>
              <div className="att-tiles">
                <div className="att-tile ok"><b>{counts.in}</b><span>In the office</span></div>
                <div className="att-tile home"><b>{counts.home}</b><span>From home</span></div>
                <div className="att-tile wait"><b>{counts.out}</b><span>Not in yet</span></div>
                <div className="att-tile off"><b>{counts.off + counts.left}</b><span>Off or left</span></div>
              </div>
              <ul className="att-board">
                {board.map((b) => (
                  <li key={b.id}>
                    <Link prefetch={false} href={q(month, b.id)} className="att-row">
                      <Person name={b.name} sub={b.detail || (b.title ?? undefined)} small photo={byId.get(b.id) ? avatarUrl(byId.get(b.id)!) : null} />
                      <span className={"pill " + b.cls}>{b.status}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="card block">
            <div className="block-head"><h2>{fmtPeriod(month)}{isThisMonth ? " so far" : ""}</h2><span className="muted">Tap someone to see their days</span></div>
            <ul className="att-roster">
              {roster.map(({ p, m }) => (
                <li key={p.id}>
                  <Link prefetch={false} href={q(month, p.id)} className="att-person">
                    <div className="att-who">
                      <Person name={p.name} sub={p.team ?? p.title ?? undefined} small photo={avatarUrl(p)} />
                      {m.noRecord ? <span className="pill s-rejected">{m.noRecord} day{m.noRecord === 1 ? "" : "s"} no record</span> : null}
                    </div>
                    <div className="att-stats">
                      <span><b>{m.present}/{m.workingDays}</b><small>present</small></span>
                      <span className={m.netLate ? "warn" : ""} title={m.lateTotal && m.overtime ? `${fmtDuration(m.lateTotal)} late − ${fmtDuration(m.overtime)} overtime` : undefined}><b>{m.netLate ? fmtDuration(m.netLate) : "0"}</b><small>{m.lateDays ? `late after OT · ${m.lateDays}d` : "late"}</small></span>
                      <span><b>{fmtHours(m.worked)}</b><small>worked</small></span>
                      <span className={m.netOvertime ? "good" : ""}><b>{m.netOvertime ? fmtDuration(m.netOvertime) : "0"}</b><small>{m.lateTotal && m.overtime ? "overtime after late" : "overtime"}</small></span>
                    </div>
                  </Link>
                </li>
              ))}
              {!roster.length ? <li className="muted">Nobody in this team.</li> : null}
            </ul>
          </div>
        </>
      ) : (
        <>
          <section className="stack" aria-label="Select a day">
            <div className="block-head"><h2>Select date</h2><span className="date-pill"><CalIcon />{fmtDate(day, { year: "numeric" })}</span></div>
            <DayStrip day={day} today={today} href={dayHref} />
          </section>
          <section className="stack" aria-label="Punches that day">
            <div className="block-head"><h2>Result by date</h2><a className="more-link" href={`#d-${day}`}>Day details</a></div>
            {results.length ? <ul className="acts">{results.map((r) => <ActivityCard key={r.key} a={r} />)}</ul> : <p className="act-none">{day > today ? "This day hasn't come yet." : "No punches on this day."}</p>}
          </section>
          {todayInfo ? <TodayCard t={todayInfo} self={target.id === me.id} name={target.name} workStart={s.workStart} grace={s.graceMinutes} today={today} /> : null}
          <MonthCard m={summary} label={`${fmtPeriod(month)}${isThisMonth ? " so far" : ""}`} />
          {isThisMonth && target.id === me.id && meTracked ? (
            <EarlyLeaveCard allowance={s.earlyLeaveMinutes} today={today} periodFrom={from} periodTo={to}
              booked={early.filter((e) => e.userId === me.id).sort((a, b) => a.workDate.localeCompare(b.workDate)).map((e) => ({ id: e.id, workDate: e.workDate, minutes: e.minutes, note: e.note, status: e.status, kind: e.kind }))} />
          ) : null}
          <MonthGrid month={month} days={days} today={today} joined={joined} />
          <LateChart days={days} today={today} joined={joined} />

          <div className="block-head"><h2>Day by day</h2><span className="muted">{summary.present} of {summary.workingDays} working days present</span></div>
          <ul className="att-days">
            {[...days].sort((a, b) => b.date.localeCompare(a.date)).map((d) => {
              const leaveLabel = d.leave ? LEAVE_TYPES[leaveTypeOf(d.leave.type)].label : null;
              const ot = overtimeOf(d);
              const noRecord = d.working && d.date >= joined && !d.punches.length && !(d.leave && d.leave.type !== "wfh") && d.date !== today;
              const open = d.punches.find((p) => !p.outAt && p.workDate !== today);
              const fix = fixCell(d);
              if (!d.working && !d.punches.length) {
                return (
                  <li key={d.date} id={`d-${d.date}`} className="att-day off">
                    <div className="d-date"><b>{d.date.slice(8)}</b><span>{weekday(d.date)}</span></div>
                    <span className="muted">{isWorkingDay(d.date, s) ? "Day off" : "Weekend / holiday"}</span>
                  </li>
                );
              }
              return (
                <li key={d.date} id={`d-${d.date}`} className={"att-day" + (d.date === today ? " today" : "") + (noRecord || d.missingOut ? " flagged" : "")}>
                  <div className="d-date"><b>{d.date.slice(8)}</b><span>{d.date === today ? "Today" : weekday(d.date)}</span></div>
                  <div className="d-main">
                    {d.punches.length ? (
                      <div className="d-times">
                        {d.punches.map((p) => (
                          <span key={p.id}>{cairoTime(p.inAt)} <i aria-hidden="true">→</i> {p.outAt ? cairoTime(p.outAt) : p.workDate === today ? "now" : "?"}</span>
                        ))}
                      </div>
                    ) : (
                      <div className="d-times none">{leaveLabel ?? (noRecord ? "No record" : "–")}</div>
                    )}
                    <div className="d-tags">
                      {d.places.length ? <span className="d-place">{d.places.map((p) => PLACE_LABEL[p] ?? p).join(", ")}</span> : null}
                      {leaveLabel && d.punches.length ? <span className="tchip" data-t={leaveTypeOf(d.leave!.type)}>{leaveLabel}</span> : null}
                      {!d.working ? <span className="pill s-info">Weekend</span> : null}
                      {d.late ? <span className="pill s-pending">Late {fmtDuration(d.late)}</span> : null}
                      {d.lateExcused ? <span className="pill s-approved">⏰ {fmtDuration(d.lateExcused)} late approved</span> : null}
                      {ot ? <span className="pill s-approved">+{fmtDuration(ot)} overtime</span> : null}
                      {d.missingOut ? <span className="pill s-rejected">No punch-out</span> : null}
                      {canFix ? d.punches.map((p) => (
                        <FixPunch key={p.id} id={p.id} userId={target.id} workDate={d.date} inTime={cairoTime24(p.inAt)} outTime={p.outAt ? cairoTime24(p.outAt) : undefined}
                          label={open?.id === p.id ? "Add punch-out" : d.punches.length > 1 ? `Edit ${cairoTime(p.inAt)}` : undefined} />
                      )) : null}
                      {canFix && noRecord ? <FixPunch userId={target.id} workDate={d.date} /> : null}
                      {fix}
                    </div>
                  </div>
                  <div className="d-hours">{d.minutes ? fmtHours(d.minutes) : ""}</div>
                </li>
              );
            })}
          </ul>
          <p className="hint">Cairo time. Late means after {fmtClock(s.workStart)} plus {s.graceMinutes} minutes. Missed a punch? Tap &ldquo;Ask HR to fix&rdquo; on that day.</p>
        </>
      )}
    </div>
  );
}
