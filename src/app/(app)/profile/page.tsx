import { teamsOf } from "@/lib/teams";
import Link from "next/link";
import { SplitText } from "@/components/motion";
import { requireUser, roleLabel, tracksAttendance } from "@/lib/auth";
import { avatarUrl } from "@/lib/files";
import { PhotoUpload } from "@/components/PhotoUpload";
import { adjustmentsFor, balanceFor, buildDays, getSettings, punchesFor, requestsFor, usersById } from "@/lib/data";
import { cairoDate, fmtClock, fmtDate, fmtDuration, fmtN, periodBounds, periodOf, WEEKDAYS } from "@/lib/time";
import { summarizeMonth, hhmm } from "@/lib/attendance";
import { earlyLeaveUsed, excusesOf } from "@/lib/social";
import { NORMAL, scheduleOf } from "@/lib/schedule";
import { BirthdayForm } from "@/components/Social";
import { PhoneForm } from "@/components/Extras";
import { AWARDS, awardsOf, type AwardKind } from "@/lib/extras";
import { fmtPeriod } from "@/lib/time";

export default async function ProfilePage() {
  const u = await requireUser();
  const today = cairoDate();
  const month = periodOf(today);
  const tracks = tracksAttendance(u);
  const [people, s, reqs, adj, punches, early] = await Promise.all([
    usersById(), getSettings(), requestsFor(u.id), adjustmentsFor(u.id),
    tracks ? punchesFor(u.id, periodBounds(month).from, today) : Promise.resolve([]),
    earlyLeaveUsed(u.id, today),
  ]);
  const manager = u.managerId ? people.get(u.managerId) : null;
  const bal = balanceFor(u, reqs, s, adj, Number(today.slice(0, 4)));
  const m = tracks
    ? summarizeMonth(buildDays(month, punches, reqs, s, u, excusesOf(early.rows).late), s, today, cairoDate(u.createdAt), excusesOf(early.rows).early)
    : null;
  const week = scheduleOf(u);
  const workdays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !s.weekend.includes(d));
  const planText = (d: number) => {
    const p = week[String(d)] ?? NORMAL;
    return p.mode === "off" ? "Off" : `${p.mode === "home" ? "Home" : "Office"}${p.half ? ("pm" in p && p.pm ? ", afternoon" : ", half") : ""}`;
  };
  const myAwards = await awardsOf(u.id);
  return (
    <div className="stack-lg profile-page">
      <div className="view-head"><div className="titles"><span className="label">You</span><SplitText text="My profile" /></div></div>
      <div className="card block"><PhotoUpload name={u.name} photo={avatarUrl(u)} /></div>
      {myAwards.length ? (
        <div className="card block">
          <h2>Your awards</h2>
          <ul className="award-badges">
            {myAwards.map((a) => {
              const k = AWARDS[a.kind as AwardKind];
              return k ? <li key={a.id}><span aria-hidden="true">{k.emoji}</span><span><b>{k.title}</b><small>{fmtPeriod(a.month)} · {a.detail}</small></span></li> : null;
            })}
          </ul>
        </div>
      ) : null}
      {m ? (
        <div className="card block">
          <h2>This month so far</h2>
          <div className="profile-stats">
            <div><small>On time</small><b>{m.onTimeRate == null ? "–" : `${m.onTimeRate}%`}</b><span>{m.onTime} of {m.present} days</span></div>
            <div><small>Streak</small><b>{m.streak} 🔥</b><span>days on time in a row</span></div>
            <div><small>Late</small><b>{m.lateTotal ? fmtDuration(m.lateTotal) : "0m"}</b><span>{m.lateDays} {m.lateDays === 1 ? "day" : "days"}</span></div>
            <div><small>Overtime</small><b>{fmtDuration(m.overtime)}</b><span>{m.netLate ? `${fmtDuration(m.netLate)} still to cover` : "late time covered"}</span></div>
            <div><small>Avg. arrival</small><b>{m.avgArrival == null ? "–" : hhmm(m.avgArrival)}</b><span>work starts {fmtClock(s.workStart)}</span></div>
            <div><small>Annual leave</small><b>{fmtN(bal.left)}</b><span>of {fmtN(bal.allowance)} days left</span></div>
          </div>
          <div className="row-wrap"><Link prefetch={false} href="/attendance" className="btn">Full attendance</Link></div>
        </div>
      ) : null}
      {tracks ? (
        <div className="card block">
          <h2>Your work week</h2>
          <div className="profile-week">
            {workdays.map((d) => {
              const p = week[String(d)] ?? NORMAL;
              return <div key={d} className={`pw-${p.mode}${p.half ? " half" : ""}`}><small>{WEEKDAYS[d]}</small><b>{planText(d)}</b></div>;
            })}
          </div>
          <p className="hint">Set by HR or an admin. Ask them if it&apos;s wrong.</p>
        </div>
      ) : null}
      <div className="card block">
        <h2>About you</h2>
        <dl className="profile-facts">
          <div><dt>Name</dt><dd>{u.name}</dd></div>
          <div><dt>Work email</dt><dd>{u.email ?? `@${u.username}`}</dd></div>
          {u.title ? <div><dt>Job title</dt><dd>{u.title}</dd></div> : null}
          {teamsOf(u).length ? <div><dt>{teamsOf(u).length > 1 ? "Teams" : "Team"}</dt><dd>{teamsOf(u).join(", ")}</dd></div> : null}
          <div><dt>Role</dt><dd>{roleLabel(u)}</dd></div>
          <div><dt>Requests go to</dt><dd>{u.isCeo ? "Approved automatically" : manager ? `${manager.name}, then the CEO` : "The CEO"}</dd></div>
          {u.startDate ? <div><dt>Started</dt><dd>{fmtDate(u.startDate, { weekday: undefined, year: "numeric" })}</dd></div> : null}
        </dl>
        <BirthdayForm value={u.birthday} />
        <PhoneForm value={u.phone} />
        <p className="hint">Something wrong here? Ask an admin to fix it on the People page.</p>
        <div className="row-wrap"><Link prefetch={false} href="/change-password" className="btn">Change password</Link></div>
      </div>
    </div>
  );
}
