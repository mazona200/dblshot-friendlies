import Link from "next/link";
import { SplitText } from "@/components/motion";
import { requireUser, seesEveryone } from "@/lib/auth";
import { getSettings, requestsInRange, usersById } from "@/lib/data";
import { addDays, cairoDate, fmtDate, fmtMonth, isMonth, isWorkingDay, monthBounds, shiftMonth, toT, WEEKDAYS } from "@/lib/time";
import { LEAVE_TYPES, leaveTypeOf } from "@/lib/leave";
import { initials } from "@/components/Brand";
import { headers } from "next/headers";
import { CalendarSync } from "@/components/CalendarSync";
import { ReminderForm, ReminderRemove } from "@/components/Reminders";
import { remindersFor } from "@/lib/social";
import { tracksAttendance } from "@/lib/auth";
import { planFor } from "@/lib/schedule";

async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "dblshot-friendlies.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const today = cairoDate();
  const month = isMonth(sp.month) ? sp.month : today.slice(0, 7);
  const { from, to } = monthBounds(month);
  const s = await getSettings();
  const [reqs, people, monthRems, upcoming] = await Promise.all([
    requestsInRange(from, to, ["approved", "pending_manager", "pending_ceo"]),
    usersById(),
    remindersFor(u.id, from, to),
    remindersFor(u.id, today, addDays(today, 60)),
  ]);
  const canShare = u.isAdmin || u.isHr || u.isCeo;
  const detailed = seesEveryone(u);
  // Teammates' pending requests stay private; you see your own pending ones.
  const shown = reqs.filter((r) => r.status === "approved" || r.userId === u.id);
  // Regular days off and home days from each person's work week.
  const regulars = [...people.values()].filter((p) => p.active && p.approved && tracksAttendance(p));
  const weekPlans = (d: string) => regulars
    .map((p) => ({ p, plan: planFor(p, d) }))
    .filter(({ p, plan }) => (plan.mode !== "office" || plan.half) && !shown.some((r) => r.userId === p.id && r.startDate <= d && r.endDate >= d));

  const lead = new Date(toT(from)).getUTCDay(); // 0 = Sunday
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = from; d <= to; d = addDays(d, 1)) cells.push(d);

  const holidays = new Map(s.holidays.map((h) => [h.date, h.name || "Public holiday"]));
  const offDays = shown.filter((r) => r.status === "approved" && r.type !== "wfh").length;

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">Team calendar</span><SplitText text="Who's off" /></div>
        <div className="month-step">
          <Link prefetch={false} className="btn" href={`/calendar?month=${shiftMonth(month, -1)}`} aria-label="Previous month">‹</Link>
          <strong>{fmtMonth(month)}</strong>
          <Link prefetch={false} className="btn" href={`/calendar?month=${shiftMonth(month, 1)}`} aria-label="Next month">›</Link>
        </div>
      </div>
      <div className="cal-legend">
        <span className="who-chip"><span className="initials sm">AB</span><span>Off</span></span>
        <span className="who-chip wfh"><span className="initials sm">AB</span><span>Working from home</span></span>
        <span className="who-chip pending"><span className="initials sm">AB</span><span>Your request, waiting</span></span>
        <span className="who-chip regular"><span className="initials sm">AB</span><span>Regular day off / home (work week)</span></span>
        <span className="rem-chip">🔔 <span>Reminder</span></span>
        <span>{offDays ? `${offDays} approved time-off ${offDays === 1 ? "request" : "requests"} this month` : "No approved time off this month yet"}</span>
      </div>
      <div className="cal-wrap">
        <div className="cal">
          {WEEKDAYS.map((d) => <div key={d} className="dow">{d}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={`x${i}`} className="day out" aria-hidden="true" />;
            const working = isWorkingDay(d, s);
            const hol = holidays.get(d);
            const on = shown.filter((r) => r.startDate <= d && r.endDate >= d);
            const rems = monthRems.filter((r) => r.date === d);
            const cls = ["day", working ? "" : "off", d === today ? "today" : "", !on.length && !hol && !rems.length ? "empty-day" : ""].join(" ");
            return (
              <div key={d} className={cls} style={{ "--ci": i } as React.CSSProperties}>
                <div className="num-d"><span>{Number(d.slice(8))}</span><span className="dow-sm">{WEEKDAYS[new Date(toT(d)).getUTCDay()]}</span></div>
                {hol ? <span className="hol">{hol}</span> : null}
                {working ? on.map((r) => {
                  const name = people.get(r.userId)?.name ?? "Teammate";
                  const wfh = r.type === "wfh";
                  const label = r.userId === u.id ? "You" : name.split(" ")[0];
                  const title = `${name}: ${detailed || r.userId === u.id ? LEAVE_TYPES[leaveTypeOf(r.type)].label : wfh ? "Working from home" : "Off"}${r.half ? " (half day)" : ""}${r.status !== "approved" ? " · waiting for approval" : ""}`;
                  return (
                    <span key={r.id} className={["who-chip", wfh ? "wfh" : "", r.status !== "approved" ? "pending" : "", r.userId === u.id ? "me" : ""].join(" ")} title={title}>
                      <span className="initials sm" aria-hidden="true">{initials(name)}</span>
                      <span>{label}{r.half ? " ½" : ""}</span>
                    </span>
                  );
                }) : null}
                {working ? weekPlans(d).map(({ p, plan }) => {
                  const label = p.id === u.id ? "You" : p.name.split(" ")[0];
                  const what = plan.mode === "off" ? "Day off" : plan.mode === "home" ? "Home" : "Office";
                  return (
                    <span key={`w${p.id}`} className={["who-chip", "regular", plan.mode === "home" ? "wfh" : "", plan.mode === "office" ? "half-office" : "", p.id === u.id ? "me" : ""].join(" ")} title={`${p.name}: ${what}${plan.half ? ", half day" : ""} (work week)`}>
                      <span className="initials sm" aria-hidden="true">{initials(p.name)}</span>
                      <span>{label}{plan.half ? " ½" : ""}</span>
                    </span>
                  );
                }) : null}
                {rems.map((r) => (
                  <span key={`r${r.id}`} className={"rem-chip" + (r.everyone ? " shared" : "")} title={`${r.title}${r.time ? ` · ${r.time}` : ""}${r.note ? ` · ${r.note}` : ""}${r.everyone ? " · for everyone" : ""}`}>
                    🔔 <span>{r.time ? `${r.time} ` : ""}{r.title}</span>
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
      <div className="cal-two">
        <ReminderForm today={today} canShare={canShare} />
        <div className="card block">
          <div className="block-head"><h2>Coming up</h2><span className="muted">Next 60 days</span></div>
          {upcoming.length ? (
            <ul className="rem-list">
              {upcoming.map((r) => (
                <li key={r.id}>
                  <span className="rem-date"><b>{Number(r.date.slice(8))}</b><small>{fmtDate(r.date, { weekday: undefined, day: undefined, month: "short" })}</small></span>
                  <span className="rem-body">
                    <strong>{r.title}</strong>
                    <small className="muted">{fmtDate(r.date, { weekday: "short", day: undefined, month: undefined })}{r.time ? ` · ${r.time}` : " · all day"}{r.everyone ? ` · for everyone${r.userId !== u.id ? `, from ${people.get(r.userId)?.name.split(" ")[0] ?? "a teammate"}` : ""}` : ""}{r.note ? ` · ${r.note}` : ""}</small>
                  </span>
                  {r.userId === u.id || (r.everyone && canShare) ? <ReminderRemove id={r.id} /> : null}
                </li>
              ))}
            </ul>
          ) : <p className="muted">No reminders yet. Add one and you&apos;ll get a notification on the day.</p>}
        </div>
      </div>
      <CalendarSync initialToken={u.calendarToken} origin={await siteOrigin()} />
      <p className="hint">Tap or hover a name to see details. Reasons are only visible to you, HR and the CEO. Weekends and public holidays are shaded.</p>
    </div>
  );
}
