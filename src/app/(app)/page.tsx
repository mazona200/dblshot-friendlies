import Link from "next/link";
import { Suspense } from "react";
import { TodayWidgets } from "@/components/TodayWidgets";
import { requireUser, tracksAttendance } from "@/lib/auth";
import {
  activeUsers, adjustmentsFor, balanceFor, buildDays, getSettings, openPunch, punchesFor, punchesInRange, punchMinutes, requestsFor, requestsInRange, usageFor, usersById, lateBy,
} from "@/lib/data";
import { TodayBoard, todayRows } from "@/components/TodayBoard";
import { DayBreakdown } from "@/components/DayBreakdown";
import { COVER_BY_DAY, summarizeMonth } from "@/lib/attendance";
import { addDays, cairoDate, cairoHour, cairoTime, countWorkingDays, fmtClock, fmtDate, fmtDays, fmtDuration, fmtHours, fmtN, fmtRange, isWorkingDay, periodBounds, periodOf, toT, WEEKDAYS } from "@/lib/time";
import { LEAVE_TYPES, STATUS_CLASS, STATUS_LABEL, isPending, leaveTypeOf } from "@/lib/leave";
import { Avatar, Person } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { PunchCard } from "@/components/PunchCard";
import { RequestSheet } from "@/components/RequestSheet";
import { CancelRequest } from "@/components/CancelRequest";
import { AddToCalendar } from "@/components/CalendarSync";
import { RequestDoc } from "@/components/DocUpload";
import { documentsFor } from "@/lib/files";
import { internLeaveFrom, opensLater, recentAnnouncements } from "@/lib/data";
import { Trail } from "@/components/Trail";
import { AppBanner, PushNudge } from "@/components/pwa";
import { getDb, schema } from "@/db";
import { eq } from "drizzle-orm";
import { CountUp } from "@/components/fx";
import { Greeting, HomeGrid } from "@/components/HomeGrid";
import { isTabId } from "@/lib/homeTabs";
import { cookies } from "next/headers";
import { CustomizeButton } from "@/components/Customize";
import { breakroomSummary } from "@/lib/fun";
import { celebrationsFrom, earlyLeaveUsed, excusesOf, pollsFor, recentKudos } from "@/lib/social";
import { EarlyLeaveCard } from "@/components/EarlyLeave";
import { planFor, rulesFor } from "@/lib/schedule";
import { KudosForm, KudosRemove, PollBox, PollComposer } from "@/components/Social";
import { leaveForecast } from "@/lib/forecast";
import { AWARDS, latestAwards, moodEmoji, moodMessage, moodToday, quoteOfDay, recentQuotes, sentQuoteToday, wishesFor, type AwardKind } from "@/lib/extras";
import { MoodPicker, QuoteForm, QuoteRemove, QuoteVote, WishForm } from "@/components/Extras";
import { fmtPeriod } from "@/lib/time";

export default async function Home({ searchParams }: { searchParams: Promise<{ new?: string; tab?: string }> }) {
  const [u, s] = await Promise.all([requireUser(), getSettings()]);
  const today = cairoDate();
  // Their own week: personal days off, home days and half days.
  const myRules = rulesFor(s, u);
  const myPlan = planFor(u, today);
  const savedTab = (await cookies()).get("home-tab")?.value;
  const sp = await searchParams;
  const homeTab = sp.new === "request" ? "requests" : isTabId(sp.tab) ? sp.tab : isTabId(savedTab) ? savedTab : "today";
  const year = today.slice(0, 4);
  const weekStart = addDays(today, -new Date(toT(today)).getUTCDay());
  const weekEnd = addDays(weekStart, 6);
  const [mine, weekPunches, open, upcoming, people, fun, team, todayPunches, adj, news, early, kudos, polls] = await Promise.all([
    requestsFor(u.id),
    punchesFor(u.id, weekStart, weekEnd),
    openPunch(u.id),
    requestsInRange(today, addDays(today, 30), ["approved"]),
    usersById(),
    breakroomSummary(u.id),
    activeUsers(),
    punchesInRange(today, today),
    adjustmentsFor(u.id),
    recentAnnouncements(6),
    earlyLeaveUsed(u.id, today),
    recentKudos(4),
    pollsFor(u.id, 6),
  ]);
  // Late time this month, and how much overtime has made up for it so far (the 20th is the last day to make it up).
  const period = periodOf(today);
  const excused = excusesOf(early.rows);
  const monthPunches = tracksAttendance(u) ? await punchesFor(u.id, periodBounds(period).from, today) : [];
  const monthSum = tracksAttendance(u)
    ? summarizeMonth(buildDays(period, monthPunches, mine, s, u, excused.late), s, today, cairoDate(u.createdAt), excused.early)
    : null;
  const lateCover = monthSum && monthSum.lateTotal > 0 ? { late: monthSum.lateTotal, covered: Math.min(monthSum.lateTotal, monthSum.overtime) } : null;
  const hasPushDevice = (await (await getDb()).select({ id: schema.pushSubscriptions.id }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, u.id)).limit(1)).length > 0;
  const parties = celebrationsFrom(team, today, 14);
  const bdayToday = parties.filter((c) => c.kind === "birthday" && c.inDays === 0).map((c) => c.user);
  const [mood, quotes, awards, wishes] = await Promise.all([
    moodToday(today, u.id),
    recentQuotes(u.id),
    latestAwards(today),
    wishesFor(bdayToday.map((p) => p.id), Number(year)),
  ]);
  const qod = quoteOfDay(quotes, await sentQuoteToday(today));
  const canRemoveQuote = (q: { authorId: number | null; saidById: number | null }) => q.authorId === u.id || q.saidById === u.id || u.isAdmin || u.isHr;
  const seesMoods = u.isHr || u.isCeo;
  const openPolls = polls.filter((p) => p.open).slice(0, 2);
  const firstName = (id: number | null) => (id ? people.get(id)?.name.split(" ")[0] ?? "Someone" : "Someone");

  const tracks = tracksAttendance(u);
  const intern = u.isIntern && typeof u.annualDays !== "number";
  const internFrom = intern ? internLeaveFrom(u) : null;
  const todays = weekPunches.filter((p) => p.workDate === today);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    const ps = weekPunches.filter((p) => p.workDate === d);
    const leave = mine.find((r) => r.status === "approved" && r.startDate <= d && r.endDate >= d);
    const mins = ps.reduce((a, p) => a + punchMinutes(p), 0);
    return { d, working: isWorkingDay(d, myRules), mins, leave, missed: !ps.length && d < today && isWorkingDay(d, myRules) && !(leave && leave.type !== "wfh") };
  });
  const weekMins = week.reduce((a, w) => a + w.mins, 0);
  const holidaysAhead = s.holidays.filter((h) => h.date >= today && h.date <= addDays(today, 120)).slice(0, 4);

  const usage = usageFor(mine, myRules, year);
  const bal = balanceFor(u, mine, s, adj, Number(year));
  const total = bal.allowance;
  const used = bal.used;
  const left = bal.left;
  const later = opensLater(u, s, adj, today);
  const forecast = leaveForecast(mine, s, today, left, usage.pendingAnnual);
  const cells = Math.min(60, Math.max(Math.ceil(total), Math.ceil(used + usage.pendingAnnual)));
  const pips = Array.from({ length: cells }, (_, i) =>
    i >= total && i < used ? "overdraw" : i + 1 <= used ? "used" : i < used ? "half" : i < used + usage.pendingAnnual ? "pend" : "");

  const hr = cairoHour();
  const part = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
  const dateLabel = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Cairo" });

  const fyi = u.ccId ? people.get(u.ccId)?.name.split(" ")[0] : null;
  const routeShort = u.isCeo ? "Approved automatically" : `${u.managerId ? `To ${people.get(u.managerId)?.name.split(" ")[0] ?? "your manager"}, then the CEO` : "To the CEO"}${fyi ? ` · FYI ${fyi}` : ""}`;
  const routeLong = u.isCeo ? "Your requests are approved automatically." : `${u.managerId ? `Goes to ${people.get(u.managerId)?.name ?? "your manager"}, then the CEO.` : "Goes straight to the CEO for approval."}${fyi ? ` ${fyi} gets a heads-up.` : ""}`;
  const outToday = upcoming.filter((r) => r.startDate <= today && r.endDate >= today && r.type !== "wfh");
  const stale = open && open.workDate !== today ? open : null;
  const current = open && open.workDate === today ? open : null;
  const workedMin = todays.filter((p) => p.outAt).reduce((a, p) => a + punchMinutes(p), 0);
  const todayLeave = mine.find((r) => r.status === "approved" && r.startDate <= today && r.endDate >= today) ?? null;

  const docs = await documentsFor(mine.map((r) => r.id));
  const fresh = news.filter((a) => a.pinned || Date.now() - a.createdAt.getTime() < 14 * 86_400_000).slice(0, 2);
  const comingUp = mine.filter((r) => r.endDate >= today && r.status !== "cancelled").sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  const earlier = mine.filter((r) => r.endDate < today || r.status === "cancelled").slice(0, 25);

  const typeSubs: Record<string, string> = {
    annual: `${fmtN(Math.max(0, left))} days left`,
    casual: `${fmtN(Math.max(0, Math.min(s.casualCap - usage.casual, left)))} of ${fmtN(s.casualCap)} left`,
    sick: "Past dates are fine",
    wfh: "No balance used",
    unpaid: "Not from your balance",
    other: "Explain in the note",
  };

  return (
    <div className="stack-lg">
      <AppBanner />
      <PushNudge hasDevice={hasPushDevice} />
      <div className="hello">
        <div className="hello-text">
          <span className="label">{dateLabel}</span>
          <Greeting part={part} firstName={u.name.split(" ")[0]} />
        </div>
        <div className="hello-side">
        <CustomizeButton className="btn" />
        <div className="pillbox">
          {outToday.length ? (
            <>
              <span className="faces">
                {outToday.slice(0, 4).map((r) => (
                  <Avatar key={r.id} name={people.get(r.userId)?.name ?? "?"} photo={people.get(r.userId) ? avatarUrl(people.get(r.userId)!) : null} className="sm" />
                ))}
              </span>
              <span>{outToday.length === 1 ? "1 person off today" : `${outToday.length} people off today`}</span>
            </>
          ) : (
            <><span className="dot" /><span>Everyone is in today</span></>
          )}
        </div>
        </div>
      </div>

      {fresh.length ? (
        <Link prefetch={false} href="/announcements" className="ann-home" transitionTypes={["nav-forward"]}>
          <span className="ann-home-ico" aria-hidden="true">📣</span>
          <span className="ann-home-text">
            {fresh.map((a) => (
              <span key={a.id} className="ann-home-item"><b>{a.title}</b><small>{a.body}</small></span>
            ))}
          </span>
          <span className="ann-home-all">All news <span aria-hidden="true">→</span></span>
        </Link>
      ) : null}

      <HomeGrid initialTab={homeTab} cards={{
        today: (
          <Suspense fallback={<div className="card block a-today"><div className="widgets"><section className="wg"><span className="wg-label">Weather</span></section><section className="wg"><span className="wg-label">Next prayer</span></section></div></div>}>
            <TodayWidgets />
          </Suspense>
        ),
        punch: !tracks ? null : (
        <div className="card a-punch">
          <PunchCard
            current={current ? { inAt: current.inAt.toISOString(), inTime: cairoTime(current.inAt), place: current.inPlace } : null}
            sessions={todays.filter((p) => p.outAt).map((p) => `${cairoTime(p.inAt)}–${cairoTime(p.outAt)}`)}
            workedMin={workedMin}
            late={todays[0] ? lateBy(todays[0].inAt, s, u) : 0}
            stale={stale ? `You didn't punch out on ${fmtRange(stale.workDate, stale.workDate)} (in at ${cairoTime(stale.inAt)}). Open Attendance and tap “Ask HR to fix” on that day.` : null}
            todayNote={todayLeave ? (todayLeave.type === "wfh" ? "You're working from home today. Punch in when you start." : `You're on ${LEAVE_TYPES[leaveTypeOf(todayLeave.type)].label.toLowerCase()} leave today.`)
              : myPlan.mode === "off" ? "Today is one of your days off. Enjoy it."
              : myPlan.mode === "home" ? `Today is a home day${myPlan.half ? " (half day)" : ""}. Punch in when you start.`
              : myPlan.half ? "Today is a half day for you." : null}
            workStart={fmtClock(s.workStart)}
            autoOk={!todayLeave && myPlan.mode === "office" && isWorkingDay(today, myRules)}
            qrOnly={s.requireQr && !(todayLeave && todayLeave.type === "wfh") && myPlan.mode !== "home"}
            rangeM={s.enforceLocation && !(todayLeave && todayLeave.type === "wfh") && myPlan.mode !== "home" ? s.officeRadiusM : null}
          />
          {lateCover ? (
            <div className="cover-late">
              <div className="cover-head">
                <b>Late since the 21st</b>
                <span className={lateCover.covered >= lateCover.late ? "ok" : ""}>{fmtDuration(lateCover.covered)} of {fmtDuration(lateCover.late)} covered</span>
              </div>
              <div className="early-track" role="img" aria-label={`${fmtDuration(lateCover.covered)} of ${fmtDuration(lateCover.late)} late time covered by overtime`}>
                <i style={{ width: `${Math.round((lateCover.covered / lateCover.late) * 100)}%` }} />
              </div>
              <p className="hint">{lateCover.covered >= lateCover.late
                ? "All covered by overtime. Nice 👏"
                : today === periodBounds(period).to
                  ? `Today is the last day: stay ${fmtDuration(lateCover.late - lateCover.covered)} longer to make it up.`
                  : `Stay ${fmtDuration(lateCover.late - lateCover.covered)} longer by ${fmtDate(periodBounds(period).to, { weekday: undefined, year: undefined })} to make it up. Today's extra time counts once the day is over.`}</p>
            </div>
          ) : null}
          {s.earlyLeaveMinutes ? (
            <details className="early-more">
              <summary>Late or leaving early? <span className="muted">{fmtHours(Math.max(0, s.earlyLeaveMinutes - early.minutes))} left until the {COVER_BY_DAY}th</span></summary>
              <EarlyLeaveCard compact allowance={s.earlyLeaveMinutes} today={today} periodFrom={periodBounds(period).from} periodTo={periodBounds(period).to} booked={early.rows.map((r) => ({ id: r.id, workDate: r.workDate, minutes: r.minutes, note: r.note, status: r.status, kind: r.kind }))} />
            </details>
          ) : null}
        </div>
        ),
        request: (
        <div className="card block a-form">
          <div className="block-head"><h2>New request</h2><span className="muted" style={{ fontSize: ".85rem" }}>{routeShort}</span></div>
          <RequestSheet
            rules={{ weekend: myRules.weekend, holidays: s.holidays }}
            typeSubs={typeSubs}
            annualLeft={left}
            casualLeft={Math.max(0, Math.min(s.casualCap - usage.casual, left))}
            route={routeLong}
          />
        </div>
        ),
        balance: (
        <div className="navy a-bal" aria-label="Your annual balance">
          <span className="label">Annual leave · {year}</span>
          <div className="bal-top">
            <span className={"bal-num num" + (left < 0 ? " over" : "")}><CountUp value={left} decimals={Number.isInteger(left) ? 0 : 1} /></span>
            <span className="bal-of">days left<small>of {fmtN(total)} this year</small></span>
          </div>
          <div className="pips" aria-hidden="true">{pips.map((c, i) => <i key={i} className={"pip " + c} style={{ "--i": i } as React.CSSProperties} />)}</div>
          <div className="legend" aria-hidden="true">
            <span><i className="pip used" />Used</span>
            <span><i className="pip pend" />Waiting for approval</span>
            <span><i className="pip" />Left</span>
          </div>
          <p>
            {intern && total === 0
              ? `As an intern, your annual leave starts after 6 months${internFrom ? `, on ${fmtDate(internFrom, { weekday: undefined })}` : " (ask HR to add your start date)"}. Sick days and WFH work as usual.`
              : left < 0
              ? `You're ${fmtN(-left)} ${-left === 1 ? "day" : "days"} over your allowance. Talk to HR about the extra days.`
              : usage.pendingAnnual
                ? `${fmtDays(usage.pendingAnnual)} more waiting for approval. ${fmtN(used)} used so far.`
                : used ? `${fmtN(used)} used so far this year.` : "Nothing used yet this year. Go plan something."}
          </p>
          {forecast ? <p className="carry-note">📈 {forecast}</p> : null}
          {later && !intern ? <p className="carry-note">🗓️ {fmtN(later.days)} more days open on {fmtDate(later.date, { weekday: undefined })}.</p> : null}
          {bal.carriedLeft > 0 ? (
            <p className="carry-note">⏳ {fmtN(bal.carriedLeft)} of these are carried over from last year. Use them by {fmtDate(bal.carryDeadline!, { weekday: undefined })} or they expire.</p>
          ) : bal.expired > 0 ? (
            <p className="carry-note">{fmtN(bal.expired)} carried-over days expired on {fmtDate(bal.carryDeadline!, { weekday: undefined })}.</p>
          ) : bal.carried < 0 ? (
            <p className="carry-note">Includes {fmtN(-bal.carried)} days overdrawn last year.</p>
          ) : null}
          <dl className="stats">
            <div><dt>Casual</dt><dd><CountUp value={usage.casual} /> <small>of {fmtN(s.casualCap)}</small></dd></div>
            <div><dt>Sick</dt><dd><CountUp value={usage.sick} /> <small>days</small></dd></div>
            <div><dt>WFH</dt><dd><CountUp value={usage.wfh} /> <small>days</small></dd></div>
            <div><dt>Unpaid</dt><dd><CountUp value={usage.unpaid} /> <small>days</small></dd></div>
          </dl>
        </div>
        ),
        week: !tracks ? null : (
        <div className="card block a-week">
          <div className="block-head"><h2>This week</h2><span className="muted num">{fmtHours(weekMins)} worked</span></div>
          <div className="week">
            {week.map((w) => (
              <div key={w.d} className={["wday", w.d === today ? "today" : "", w.working ? "" : "off", w.missed ? "miss" : "", w.leave ? "leave" : ""].join(" ")}>
                <b>{WEEKDAYS[new Date(toT(w.d)).getUTCDay()]}</b>
                <strong>{w.mins ? `${Math.floor(w.mins / 60)}:${String(Math.floor(w.mins % 60)).padStart(2, "0")}` : w.missed ? "!" : "–"}</strong>
                <small>{w.leave ? LEAVE_TYPES[leaveTypeOf(w.leave.type)].label : w.missed ? "No punch" : !w.working ? "Off" : fmtDate(w.d, { weekday: undefined, month: undefined })}</small>
              </div>
            ))}
          </div>
          {week.some((w) => w.missed) ? <p className="hint">Missed a punch? Open <Link prefetch={false} href="/attendance">Attendance</Link> and tap &ldquo;Ask HR to fix&rdquo; on that day.</p> : null}
        </div>
        ),
        breakroom: (
        <div className="card block a-break">
          <div className="block-head"><h2>Break room</h2><span className="pill s-info">{fun.points} pts{fun.rank ? ` · #${fun.rank}` : ""}</span></div>
          {fun.total ? (
            <p>{fun.left ? <>🔎 <b>{fun.left} of {fun.total}</b> hidden things still to find. Next clue: <i>{fun.nextClue}</i></> : <>You found everything this round. Nice!</>}</p>
          ) : (
            <p className="muted">No hunt running.</p>
          )}
          <div><Link prefetch={false} href="/break" className="btn primary">Take a 30-min break <span className="arr" aria-hidden="true">→</span></Link></div>
        </div>
        ),
        requests: (
        <div className="card block a-list">
          <div className="block-head"><h2>Your requests</h2><span className="muted num">{mine.length ? `${mine.length} total` : ""}</span></div>
          {!mine.length ? (
            <div className="empty">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/mark.png" alt="" />
              <strong>No requests yet</strong>
              Your first one shows up here with its status the moment you send it.
            </div>
          ) : null}
          {comingUp.length ? <><span className="label">Coming up</span><RequestList items={comingUp} people={people} /></> : null}
          {earlier.length ? <><span className="label">Earlier</span><RequestList items={earlier} people={people} /></> : null}
        </div>
        ),
        inToday: <TodayBoard rows={todayRows(team.filter(tracksAttendance), todayPunches, upcoming.filter((r) => r.startDate <= today && r.endDate >= today))} meId={u.id} />,
        off: (
        <div className="card block a-off">
          <div className="block-head"><h2>Who&apos;s out</h2><span className="label">Next 30 days</span></div>
          {upcoming.length ? (
            <ul className="list">
              {upcoming.slice(0, 30).map((r) => {
                const now = r.startDate <= today && r.endDate >= today;
                const wfh = r.type === "wfh";
                return (
                  <li key={r.id}>
                    <div className="req-line">
                      <Person name={people.get(r.userId)?.name ?? "Teammate"} small photo={people.get(r.userId) ? avatarUrl(people.get(r.userId)!) : null} />
                      <span className="req-days">{fmtRange(r.startDate, r.endDate)}{r.half ? " (half)" : ""}</span>
                      {wfh ? <span className="tchip" data-t="wfh">WFH</span> : null}
                      {now ? <span className="today">{wfh ? "Remote today" : "Off today"}</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty">Nobody has approved time off in the next 30 days.</div>
          )}
        </div>
        ),
        mood: (
        <div className="card block a-mood">
          <div className="block-head"><h2>How are you today?</h2><span className="label">{mood.count ? `Team ${moodEmoji(Math.round(mood.avg!))} · ${mood.count} answered` : "Be the first"}</span></div>
          <MoodPicker mine={mood.mine} />
          {mood.mine ? <p className="mood-msg" dir="rtl">{moodMessage(mood.mine, u.id, today)}</p> : null}
          {seesMoods && mood.rows.length ? (
            <details className="mood-hr"><summary className="muted">Each person (HR only)</summary>
              <ul className="mood-people">{mood.rows.map((r) => <li key={r.userId}>{moodEmoji(r.mood)} {people.get(r.userId)?.name ?? "Someone"}</li>)}</ul>
            </details>
          ) : <p className="hint">Only HR sees your answer. The team sees the average.</p>}
        </div>
        ),
        quote: (
        <div className="card block a-quote">
          <div className="block-head"><h2>Quote of the day</h2><span className="label">Most 😂 this week</span></div>
          {qod ? (
            <figure className="qod">
              <blockquote dir="auto">“{qod.text}”</blockquote>
              <figcaption>— {qod.saidById ? people.get(qod.saidById)?.name ?? "Someone" : "Someone"}</figcaption>
              <div className="qod-actions">
                <QuoteVote id={qod.id} votes={qod.votes} mine={qod.mine} />
                {canRemoveQuote(qod) ? <QuoteRemove id={qod.id} /> : null}
              </div>
            </figure>
          ) : <p className="muted">Nothing yet. Heard something funny in the office? Add it.</p>}
          {quotes.length > 1 ? (
            <details className="kudos-more"><summary className="btn">Vote on more ({quotes.length - 1})</summary>
              <ul className="quote-list">
                {quotes.filter((q) => q.id !== qod?.id).slice(0, 10).map((q) => (
                  <li key={q.id}><span dir="auto">“{q.text}” <small>— {q.saidById ? people.get(q.saidById)?.name.split(" ")[0] ?? "Someone" : "Someone"}</small></span><span className="qod-actions"><QuoteVote id={q.id} votes={q.votes} mine={q.mine} />{canRemoveQuote(q) ? <QuoteRemove id={q.id} /> : null}</span></li>
                ))}
              </ul>
            </details>
          ) : null}
          <details className="kudos-more"><summary className="btn">Add a quote</summary>
            <QuoteForm people={team.map((p) => ({ id: p.id, name: p.name }))} />
          </details>
        </div>
        ),
        awards: awards ? (
        <div className="card block a-awards">
          <div className="block-head"><h2>Awards · {fmtPeriod(awards.month)}</h2><span className="label">🏆</span></div>
          <ul className="award-list">
            {awards.rows.map((a) => {
              const k = AWARDS[a.kind as AwardKind];
              const w = people.get(a.userId);
              return k && w ? (
                <li key={a.id} className={a.userId === u.id ? "award-me" : ""}>
                  <span className="award-emoji" aria-hidden="true">{k.emoji}</span>
                  <Person name={w.name} small photo={avatarUrl(w)} />
                  <span className="award-what"><b>{k.title}</b><small>{a.detail}</small></span>
                </li>
              ) : null;
            })}
          </ul>
        </div>
        ) : null,
        celebrate: parties.length || !u.birthday ? (
        <div className="card block a-party">
          <div className="block-head"><h2>Celebrations</h2><span className="label">Next 2 weeks</span></div>
          {parties.length ? (
            <ul className="party-list">
              {parties.map((c) => (
                <li key={c.kind + c.user.id} className={c.inDays === 0 ? "now" : ""}>
                  <Person name={c.user.name} small photo={avatarUrl(c.user)} />
                  <span className="party-what">
                    {c.kind === "birthday"
                      ? c.inDays === 0 ? (c.user.id === u.id ? "🎂 Happy birthday to you!" : "🎂 Birthday today!") : `🎂 Birthday ${c.inDays === 1 ? "tomorrow" : fmtDate(c.date, { year: undefined })}`
                      : `🎉 ${c.years} ${c.years === 1 ? "year" : "years"} at Dblshot${c.inDays === 0 ? " today!" : c.inDays === 1 ? " tomorrow" : ` on ${fmtDate(c.date, { year: undefined, weekday: undefined })}`}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="muted">No birthdays or work anniversaries in the next two weeks.</p>}
          {bdayToday.map((b) => {
            const mineW = wishes.filter((w) => w.toId === b.id);
            const sent = mineW.some((w) => w.fromId === u.id);
            return (
              <div key={b.id} id={b.id === u.id ? "wishes" : undefined} className={"wish-wall" + (b.id === u.id ? " mine" : "")}>
                <div className="wish-head">{b.id === u.id ? `🎉 Your birthday wall · ${mineW.length} ${mineW.length === 1 ? "wish" : "wishes"}` : `🎂 Wish ${b.name.split(" ")[0]} a happy birthday`}</div>
                {mineW.length ? (
                  <ul className="wish-list">
                    {mineW.map((w) => <li key={w.id}><span aria-hidden="true">{w.emoji}</span><span><b>{firstName(w.fromId)}</b><small>{w.message}</small></span></li>)}
                  </ul>
                ) : b.id === u.id ? <p className="muted">Wishes from the team will show up here today.</p> : null}
                {b.id !== u.id && !sent ? <WishForm to={b.id} name={b.name.split(" ")[0]} /> : b.id !== u.id ? <p className="hint">✅ You sent your wish.</p> : null}
              </div>
            );
          })}
          {!u.birthday ? <p className="hint">Add your birthday on <Link prefetch={false} href="/profile">your profile</Link> so the team can celebrate with you.</p> : null}
        </div>
        ) : null,
        polls: (
        <div className="card block a-polls">
          <div className="block-head"><h2>Polls</h2></div>
          {openPolls.map((p) => (
            <PollBox key={p.id} p={{ id: p.id, question: p.question, options: p.options, counts: p.counts, total: p.total, mine: p.mine, open: p.open, closed: p.closed,
              closesLabel: p.closesOn ? `closes ${fmtDate(p.closesOn, { year: undefined })}` : null, byLine: `Asked by ${firstName(p.authorId)}`,
              canManage: p.authorId === u.id || u.isAdmin || u.isHr || u.isCeo }} />
          ))}
          {openPolls.length ? null : <p className="muted">No open polls right now.</p>}
          <details className="kudos-more"><summary className="btn">Ask the team</summary><PollComposer /></details>
        </div>
        ),
        kudos: (
        <div className="card block a-kudos">
          <div className="block-head"><h2>Kudos</h2></div>
          {kudos.length ? (
            <ul className="kudos-list">
              {kudos.map((k) => (
                <li key={k.id}>
                  <span className="kudos-emoji" aria-hidden="true">{k.emoji}</span>
                  <span><span><b>{firstName(k.fromId)}</b> → <b>{firstName(k.toId)}</b></span><small>{k.message}</small></span>
                  {k.fromId === u.id || u.isAdmin || u.isHr || u.isCeo ? <KudosRemove id={k.id} /> : null}
                </li>
              ))}
            </ul>
          ) : <p className="muted">No kudos yet. Be the first to thank someone.</p>}
          <details className="kudos-more"><summary className="btn">Send kudos</summary>
            <KudosForm compact people={team.filter((p) => p.id !== u.id).map((p) => ({ id: p.id, name: p.name }))} />
          </details>
        </div>
        ),
        holidays: holidaysAhead.length ? (
        <div className="card block a-hols">
            <div className="block-head"><h2>Coming holidays</h2><span className="label">Not counted as leave</span></div>
            <ul className="hols">
              {holidaysAhead.map((h) => (
                <li key={h.date}>
                  <span className="datebox"><b>{Number(h.date.slice(8))}</b><small>{fmtDate(h.date, { weekday: undefined, day: undefined })}</small></span>
                  <span style={{ display: "grid" }}><strong>{h.name || "Public holiday"}</strong><span className="muted" style={{ fontSize: ".85rem" }}>{fmtDate(h.date, { weekday: "long", month: undefined, day: undefined })}</span></span>
                </li>
              ))}
            </ul>
          </div>
        ) : null,
      }} />
    </div>
  );

  function RequestList({ items, people }: { items: typeof mine; people: Awaited<ReturnType<typeof usersById>> }) {
    return (
      <ul className="list">
        {items.map((r) => {
          const t = leaveTypeOf(r.type);
          return (
            <li key={r.id}>
              <div className="req-line">
                <span className="tchip" data-t={t}>{LEAVE_TYPES[t].label}</span>
                <span className="req-dates">{fmtRange(r.startDate, r.endDate)}</span>
                <span className="req-days">{fmtDays(countWorkingDays(r.startDate, r.endDate, r.half, myRules))}</span>
                <span className={"pill end " + STATUS_CLASS[r.status]}>{STATUS_LABEL[r.status]}</span>
              </div>
              {r.note ? <p className="req-note">{r.note}</p> : null}
              <DayBreakdown start={r.startDate} end={r.endDate} half={r.half} rules={myRules} companyWeekend={s.weekend} />
              {r.status !== "cancelled" ? <RequestDoc id={r.id} doc={docs.get(r.id) ?? null} canEdit sick={r.type === "sick"} /> : null}
              <Trail r={r} people={people} />
              {isPending(r.status) || (r.status === "approved" && r.endDate >= today) ? (
                <div className="row-wrap">
                  {isPending(r.status) ? <CancelRequest id={r.id} /> : null}
                  {r.endDate >= today ? <AddToCalendar requestId={r.id} /> : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    );
  }
}
