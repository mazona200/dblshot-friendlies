import { and, eq, inArray, isNull, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { tracksAttendance } from "./auth";
import { getSettings, lateBy, punchesInRange, requestsInRange } from "./data";
import { celebrationsFrom, pendingEarlyLeaves } from "./social";
import { dailyQuote } from "./daily-quotes";
import { AWARDS, computeAwards, nextQuoteToSend } from "./extras";
import { dailyReads, newsToSend, TOPIC_EMOJI } from "./reads";
import { notify } from "./notify";
import { normalizePrefs, type Alerts } from "./prefs";
import { sendPush } from "./push";
import { CAIRO, prayerTimes } from "./prayer";
import { addDays, cairoDate, cairoMinutes, cairoTime, clock12, fmtDate, fmtDuration, fmtPeriod, isWorkingDay, PERIOD_END_DAY, periodOf, shiftMonth, toT } from "./time";
import { planFor, rulesFor } from "./schedule";
import { getWeather, weatherHeadsUp } from "./weather";
import { payrollFor } from "./payroll";
import { COVER_BY_DAY } from "./attendance";
import { arDuration } from "./greeting";
import { documentsEnding } from "./desk";
import { DOCUMENTS, documentKind } from "./desk-shared";

/**
 * The scheduled notifications. Runs every 15 minutes (Vercel Hobby schedules arrive up to
 * 15 minutes late), so each alert has a window and is recorded in sent_alerts to go out once.
 */
export async function runAlerts(now = new Date()) {
  const db = await getDb();
  const s = await getSettings();
  const today = cairoDate(now);
  const minute = cairoMinutes(now);
  const working = isWorkingDay(today, s);
  const sent: string[] = [];

  /** True the first time a key is claimed, false after. */
  const once = async (key: string) => (await db.insert(schema.sentAlerts).values({ key }).onConflictDoNothing().returning()).length > 0;

  const people = (await db.select().from(schema.users).where(eq(schema.users.active, true)))
    .map((u) => ({ u, alerts: normalizePrefs(u.prefs).alerts }));
  const wants = (k: keyof Alerts) => people.filter((p) => p.alerts[k]).map((p) => p.u.id);

  // Prayer: a heads-up shortly before each prayer, with the exact time.
  const lat = s.officeLat ?? CAIRO.lat;
  const lng = s.officeLng ?? CAIRO.lng;
  for (const p of prayerTimes(today, lat, lng)) {
    const mins = Math.round((p.at.getTime() - now.getTime()) / 60000);
    if (mins > 35 || mins <= -10) continue;
    const ids = wants("prayer");
    if (!ids.length || !(await once(`prayer:${today}:${p.name}`))) continue;
    await sendPush(ids, { title: `🕌 ${p.name} at ${cairoTime(p.at)}`, body: mins > 1 ? `In about ${mins} minutes.` : "It's time to pray.", tag: "prayer" });
    sent.push(`prayer ${p.name} → ${ids.length}`);
  }

  if (working) {
    const [h, m] = s.workStart.split(":").map(Number);
    const startedAgo = minute - (h * 60 + m + s.graceMinutes);

    // Morning: whoever hasn't punched in 15 minutes after the grace period.
    if (startedAgo >= 15 && minute < 13 * 60) {
      const ids = wants("punch");
      if (ids.length && (await once(`punchin:${today}`))) {
        const punched = new Set((await db.select({ userId: schema.punches.userId }).from(schema.punches).where(eq(schema.punches.workDate, today))).map((r) => r.userId));
        const off = new Set((await requestsInRange(today, today, ["approved"])).filter((r) => r.type !== "wfh").map((r) => r.userId));
        const remind = people.filter((p) => p.alerts.punch && tracksAttendance(p.u) && !punched.has(p.u.id) && !off.has(p.u.id) && planFor(p.u, today).mode !== "off" && !planFor(p.u, today).pm).map((p) => p.u.id);
        await sendPush(remind, { title: "⏰ Don't forget to punch in", body: "Good morning! Tap here to punch in for today.", href: "/", tag: "punch" });
        sent.push(`punch-in → ${remind.length}`);
      }
    }

    // Weather: one morning heads-up when the day looks rough.
    if (minute >= 7 * 60 + 30 && minute < 11 * 60) {
      const w = await getWeather(lat, lng);
      const heads = w ? weatherHeadsUp(w) : null;
      const ids = wants("weather");
      if (heads && ids.length && (await once(`weather:${today}`))) {
        await sendPush(ids, { ...heads, href: "/", tag: "weather" });
        sent.push(`weather → ${ids.length}`);
      }
    }
  }

  // Birthdays and work anniversaries: one morning note to the team, and one to the person.
  if (minute >= 9 * 60 && minute < 12 * 60) {
    const today_ = celebrationsFrom(people.map((p) => p.u).filter((u) => u.approved), today, 0);
    for (const c of today_) {
      if (!(await once(`party:${today}:${c.kind}:${c.user.id}`))) continue;
      const first = c.user.name.split(" ")[0];
      const what = c.kind === "birthday" ? `🎂 It's ${first}'s birthday today` : `🎉 ${first} has been at Dblshot for ${c.years} ${c.years === 1 ? "year" : "years"} today`;
      const ids = people.filter((p) => p.alerts.team && p.u.id !== c.user.id).map((p) => p.u.id);
      await sendPush(ids, { title: what, body: c.kind === "birthday" ? "Leave a wish on their birthday wall 🎈" : "Say congrats when you see them.", href: "/?tab=team", tag: "party" });
      await notify([c.user.id], c.kind === "birthday"
        ? { title: "🎂 Happy birthday!", body: "From everyone at Dblshot. Your birthday wall fills up with wishes today.", href: "/?tab=team", tone: "good" }
        : { title: `🎉 Happy ${c.years}-year anniversary!`, body: "Thank you for everything you do at Dblshot.", href: "/", tone: "good" });
      sent.push(`${c.kind} ${c.user.id} → ${ids.length}`);
    }
  }

  // Quote of the day: on working days at lunchtime, the built-in quote goes to everyone,
  // plus the week's funniest office quote if there's one not sent before.
  if (working && minute >= 12 * 60 && minute < 15 * 60) {
    const ids = wants("quote");
    if (ids.length && (await once(`qod-day:${today}`))) {
      const d = dailyQuote(today);
      const q = await nextQuoteToSend();
      let body = `“${d.text}” — ${d.by}`;
      if (q) {
        await once(`qod-pick:${today}:${q.id}`);
        const who = q.saidById ? people.find((p) => p.u.id === q.saidById)?.u.name ?? "Someone" : "Someone";
        body += `\n😂 Heard in the office: “${q.text}” — ${who}`;
      }
      await sendPush(ids, { title: "💬 Quote of the day", body, href: "/?tab=today", tag: "quote" });
      sent.push(`quote${q ? ` + office ${q.id}` : ""} → ${ids.length}`);
    }
  }

  // Monthly awards: on the 21st at 10:00, for the period that ended on the 20th (up to the 25th if a run was missed).
  // Sent once per period, to everyone who wants team news.
  const awardDay = Number(today.slice(8));
  if (awardDay > PERIOD_END_DAY && awardDay <= PERIOD_END_DAY + 5 && minute >= 10 * 60 && minute < 14 * 60) {
    const month = shiftMonth(periodOf(today), -1);
    if (await once(`awards:${month}`)) {
      const won = await computeAwards(month, people.map((p) => p.u));
      if (won.length) {
        await db.insert(schema.awards).values(won.map((w) => ({ month, ...w }))).onConflictDoNothing();
        const line = won.map((w) => `${AWARDS[w.kind].emoji} ${people.find((p) => p.u.id === w.userId)?.u.name.split(" ")[0] ?? "?"}`).join("  ");
        await sendPush(wants("team"), { title: `🏆 Awards for ${fmtPeriod(month)} are in`, body: line, href: "/?tab=team", tag: "awards" });
        for (const w of won) await notify([w.userId], { title: `${AWARDS[w.kind].emoji} You won ${AWARDS[w.kind].title}!`, body: `${w.detail}. It's on your profile now.`, href: "/profile", tone: "good" });
      }
      sent.push(`awards ${month} → ${won.length}`);
    }
  }

  // Calendar reminders: at their time (schedules can run up to 15 minutes late), or at 9:00 for all-day ones.
  const due = await db.select().from(schema.reminders).where(eq(schema.reminders.date, today));
  for (const r of due) {
    const at = r.time ? Number(r.time.slice(0, 2)) * 60 + Number(r.time.slice(3)) : 9 * 60;
    if (minute < at - 10 || minute > at + (r.time ? 45 : 180)) continue;
    if (!(await once(`reminder:${r.id}`))) continue;
    const ids = r.everyone ? people.map((p) => p.u.id) : [r.userId];
    await sendPush(ids, { title: `🔔 ${r.title}`, body: [r.time ? `Today at ${r.time}` : "Today", r.note].filter(Boolean).join(" · "), href: `/calendar?month=${today.slice(0, 7)}`, tag: `reminder-${r.id}` });
    sent.push(`reminder ${r.id} → ${ids.length}`);
  }

  // Early leave waiting for the CEO: one nudge a day (from 11:00), sooner wording when it's for today.
  if (minute >= 11 * 60 && minute < 16 * 60) {
    const waiting = (await pendingEarlyLeaves()).filter((e) => e.workDate >= today);
    const ceo = people.find((p) => p.u.isCeo);
    if (waiting.length && ceo && (await once(`early-wait:${today}`))) {
      const todayOnes = waiting.filter((e) => e.workDate === today);
      const names = [...new Set(waiting.map((e) => people.find((p) => p.u.id === e.userId)?.u.name.split(" ")[0] ?? "Someone"))];
      await notify([ceo.u.id], {
        title: todayOnes.length ? `🚪 ${todayOnes.length} early leave for today still waiting` : `🚪 ${waiting.length} early leave ${waiting.length === 1 ? "request" : "requests"} waiting`,
        body: `${names.join(", ")} ${names.length === 1 ? "is" : "are"} waiting for your answer. Approve or decline in Approvals.`,
        href: "/approvals",
        tone: "action",
      });
      sent.push(`early-wait → ${waiting.length}`);
    }
  }

  // Leave requests waiting more than a day: one nudge a day to whoever has to decide.
  if (working && minute >= 10 * 60 + 30 && minute < 16 * 60) {
    const stale = (await db.select().from(schema.leaveRequests).where(inArray(schema.leaveRequests.status, ["pending_manager", "pending_ceo"])))
      .filter((r) => now.getTime() - r.createdAt.getTime() > 20 * 3600_000);
    const ceo = people.find((p) => p.u.isCeo)?.u;
    const byApprover = new Map<number, string[]>();
    for (const r of stale) {
      const who = people.find((p) => p.u.id === r.userId)?.u;
      const approver = r.status === "pending_ceo" ? ceo?.id : who?.managerId ?? ceo?.id;
      if (!approver || approver === r.userId) continue;
      byApprover.set(approver, [...(byApprover.get(approver) ?? []), who?.name.split(" ")[0] ?? "Someone"]);
    }
    for (const [approver, names] of byApprover) {
      if (!(await once(`req-wait:${today}:${approver}`))) continue;
      const list = [...new Set(names)];
      await notify([approver], {
        title: `📋 ${names.length} ${names.length === 1 ? "request" : "requests"} waiting for you`,
        body: `${list.join(", ")} ${list.length === 1 ? "has" : "have"} been waiting over a day. Approve or decline in Approvals.`,
        href: "/approvals",
        tone: "action",
      });
      sent.push(`req-wait ${approver} → ${names.length}`);
    }
  }

  // Contracts, probation periods and IDs ending within a month: HR hears once per date, all together.
  // Changing the date (a renewal) makes it a new date, so it's announced again a month before that one.
  if (working && minute >= 9 * 60 + 30 && minute < 16 * 60) {
    const hr = people.filter((p) => p.u.isHr);
    const to = (hr.length ? hr : people.filter((p) => p.u.isAdmin)).map((p) => p.u.id);
    const fresh: Awaited<ReturnType<typeof documentsEnding>> = [];
    if (to.length) for (const x of await documentsEnding(today)) if (await once(`document:${x.doc.id}:${x.doc.endsOn}`)) fresh.push(x);
    if (fresh.length) {
      const line = (x: (typeof fresh)[number]) => `${x.user.name}'s ${DOCUMENTS[documentKind(x.doc.kind)].what} ends on ${fmtDate(x.doc.endsOn, { year: "numeric" })}`;
      await notify(to, {
        title: fresh.length === 1 ? "📅 Ending within a month" : `📅 ${fresh.length} dates ending within a month`,
        body: fresh.map(line).join("\n").slice(0, 900),
        href: "/desk?tab=dates",
        tone: "action",
      });
      sent.push(`documents ${fresh.length} → ${to.length}`);
    }
  }

  // Late time can be made up until the 20th: a heads-up 3 days before, then a "last day" nudge on the 20th.
  const dayOfMonth = Number(today.slice(8));
  const lastDay = dayOfMonth === COVER_BY_DAY;
  if ((dayOfMonth === COVER_BY_DAY - 3 || lastDay) && minute >= 10 * 60 && minute < (lastDay ? 17 : 14) * 60 && (await once(`cover-late:${today}`))) {
    const rows = await payrollFor(periodOf(today));
    for (const r of rows) {
      if (lastDay && r.netLate <= 0) continue; // the last-day nudge is only for people who still owe time
      await notify([r.id], r.netLate > 0
        ? { title: lastDay ? `⏰ Last day: ${fmtDuration(r.netLate)} late time to cover` : `⏳ ${fmtDuration(r.netLate)} late time to cover`,
            body: lastDay
              ? `Today is the last day to make up late time. Stay a little longer before you punch out (overtime already counted).`
              : `You can make up late time until the ${COVER_BY_DAY}th. Stay a little longer before then (overtime already counted).`,
            href: "/attendance", tone: "action" }
        : { title: "✅ No late time to cover", body: `Late time is settled on the ${COVER_BY_DAY}th, and you're all clear this month. Nice.`, href: "/attendance", tone: "good" });
    }
    sent.push(`cover-late${lastDay ? "-last" : ""} → ${rows.length}`);
  }

  // Weekly summary, on the first working day after the weekend: who was late or missed punches last week.
  const weekday = new Date(toT(today)).getUTCDay();
  const firstDay = (Math.max(...s.weekend, -1) + 1) % 7;
  if (weekday === firstDay && minute >= 9 * 60 && minute < 13 * 60 && (await once(`weekly:${today}`))) {
    sent.push(...(await weeklySummary(today, people.map((p) => ({ u: p.u, wants: p.alerts.weekly })))));
  }

  // Same morning, for everyone: last week's latest arrival (roasted) and earliest bird.
  if (weekday === firstDay && minute >= 9 * 60 + 30 && minute < 13 * 60 && (await once(`shame:${today}`))) {
    sent.push(await hallOfShame(today, people.map((p) => p.u), wants("team")));
  }

  // Evening: still punched in 9½ hours later.
  const open = await db.select().from(schema.punches).where(and(eq(schema.punches.workDate, today), isNull(schema.punches.outAt)));
  for (const p of open) {
    const who = people.find((x) => x.u.id === p.userId);
    if (!who?.alerts.punch || now.getTime() - p.inAt.getTime() < 9.5 * 3600_000) continue;
    if (!(await once(`punchout:${p.id}`))) continue;
    await sendPush([p.userId], { title: "👋 Still punched in?", body: `You punched in at ${cairoTime(p.inAt)}. Don't forget to punch out when you leave.`, href: "/", tag: "punch" });
    sent.push(`punch-out → ${p.userId}`);
  }

  // Daily news: one notification each working day with the newest story per topic. Each story is announced once.
  // Runs last and never fails the run, because it depends on other websites.
  if (working && minute >= 11 * 60 && minute < 15 * 60) {
    try {
      const ids = wants("news");
      const done = await db.select({ key: schema.sentAlerts.key }).from(schema.sentAlerts).where(eq(schema.sentAlerts.key, `news:${today}`));
      if (ids.length && !done.length) {
        const seen = new Set((await db.select({ key: schema.sentAlerts.key }).from(schema.sentAlerts).where(like(schema.sentAlerts.key, "news-story:%"))).map((r) => r.key.slice("news-story:".length)));
        const fresh = newsToSend(await dailyReads(), seen, now.getTime());
        if (fresh.length && (await once(`news:${today}`))) {
          for (const r of fresh) await once(`news-story:${r.link}`);
          await sendPush(ids, { title: "📰 Today's reads", body: fresh.map((r) => `${TOPIC_EMOJI[r.topic]} ${r.title}`).join("\n"), href: "/announcements#reads", tag: "news" });
          sent.push(`news ${fresh.length} stories → ${ids.length}`);
        }
      }
    } catch (e) {
      console.error("news alert:", e);
    }
  }

  return { at: now.toISOString(), today, working, sent };
}

type Person = { u: import("@/db/schema").User; wants: boolean };

/** Last 7 days, per tracked person: late days and minutes, days with no punch, forgotten punch-outs. */
async function weeklySummary(today: string, people: Person[]): Promise<string[]> {
  const s = await getSettings();
  const from = addDays(today, -7), to = addDays(today, -1);
  const [punches, leave] = await Promise.all([punchesInRange(from, to), requestsInRange(from, to, ["approved"])]);
  const lines = new Map<number, string>();
  for (const { u } of people) {
    if (!tracksAttendance(u)) continue;
    let lateDays = 0, lateMin = 0, missed = 0, noOut = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (!isWorkingDay(d, rulesFor(s, u)) || d < cairoDate(u.createdAt)) continue;
      const ps = punches.filter((p) => p.userId === u.id && p.workDate === d);
      const off = leave.some((r) => r.userId === u.id && r.type !== "wfh" && r.startDate <= d && r.endDate >= d);
      if (!ps.length) { if (!off) missed++; continue; }
      const late = lateBy(ps[0].inAt, s, u);
      if (late > 0) { lateDays++; lateMin += late; }
      if (ps.some((p) => !p.outAt)) noOut++;
    }
    const bits = [
      lateDays ? `late ${lateDays}× (${fmtDuration(lateMin)})` : "",
      missed ? `${missed} ${missed === 1 ? "day" : "days"} with no punch` : "",
      noOut ? `${noOut} missing punch-out${noOut === 1 ? "" : "s"}` : "",
    ].filter(Boolean);
    if (bits.length) lines.set(u.id, `${u.name.split(" ")[0]}: ${bits.join(", ")}`);
  }
  const out: string[] = [];
  for (const { u, wants } of people) {
    if (!wants) continue;
    const all = u.isHr || u.isCeo;
    const reports = people.filter((p) => p.u.managerId === u.id).map((p) => p.u.id);
    if (!all && !reports.length) continue;
    const mine = [...lines.entries()].filter(([id]) => id !== u.id && (all || reports.includes(id))).map(([, l]) => l);
    const body = mine.length ? mine.join(" · ") : "Everyone was on time with no missed punches. 👏";
    await notify([u.id], { title: `📊 Last week${all ? "" : " in your team"}: ${mine.length ? `${mine.length} to look at` : "all good"}`, body: body.slice(0, 900), href: all ? "/attendance" : "/", tone: mine.length ? "action" : "good" });
    out.push(`weekly → ${u.id} (${mine.length})`);
  }
  return out;
}

const SHAME = [
  "تأخر {late} الأسبوع اللي فات. الكرسي بتاعه بقى يعرف الناس اللي بتعدي أكتر منه 🪑",
  "مجموع تأخيره {late}. لو التأخير كان بيتصرف بنزين كان لف مصر كلها ⛽",
  "{late} تأخير في أسبوع واحد. ده مش موظف، ده مسلسل رمضاني بيبدأ متأخر كل يوم 📺",
  "جمع {late} تأخير. إحنا بنفكر نعمله بانش مخصوص بيبدأ الضهر ☀️",
  "{late} تأخير الأسبوع اللي فات. المنبه بتاعه قدم استقالته رسمي ⏰",
  "تأخر {late}. لو فيه كاس عالم للتأخير، مصر ضامنة الدهب 🥇",
];

/** One message to everyone: who arrived latest last week (total late time) and who was the earliest on average. */
async function hallOfShame(today: string, users: import("@/db/schema").User[], ids: number[]): Promise<string> {
  const s = await getSettings();
  const from = addDays(today, -7), to = addDays(today, -1);
  const punches = await punchesInRange(from, to);
  const stats = users.filter((u) => u.approved && tracksAttendance(u)).map((u) => {
    let late = 0, arrivals = 0, days = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (!isWorkingDay(d, rulesFor(s, u))) continue;
      const first = punches.find((p) => p.userId === u.id && p.workDate === d);
      if (!first) continue;
      days++;
      late += lateBy(first.inAt, s, u);
      arrivals += cairoMinutes(first.inAt);
    }
    return { u, late, days, avg: days ? arrivals / days : 0 };
  }).filter((x) => x.days > 0);
  if (!stats.length || !ids.length) return "shame → nobody punched in";

  const worst = stats.reduce((a, b) => (b.late > a.late ? b : a));
  const bird = stats.filter((x) => x.days >= 2 && (x.u.id !== worst.u.id || worst.late === 0)).reduce<(typeof stats)[number] | null>((a, b) => (!a || b.avg < a.avg ? b : a), null);
  const first = (u: import("@/db/schema").User) => u.name.split(" ")[0];
  const week = Math.floor(toT(today) / (7 * 86_400_000));
  const roast = SHAME[week % SHAME.length].replace("{late}", arDuration(worst.late));
  const lines = [
    worst.late > 0 ? `🐢 ${first(worst.u)}: ${roast}` : "🐢 محدش اتأخر الأسبوع اللي فات. معجزة 👏",
    bird ? `🏆 Early bird: ${first(bird.u)}, in at ${clock12(Math.round(bird.avg))} on average` : "",
  ].filter(Boolean);
  await sendPush(ids, { title: "🏅 Last week's hall of shame", body: lines.join("\n"), href: "/", tag: "shame" });
  await (await getDb()).insert(schema.notifications).values(ids.map((userId) => ({ userId, title: "🏅 Last week's hall of shame", body: lines.join("\n"), href: "/", tone: "info" })));
  return `shame ${worst.u.id}/${bird?.u.id ?? "-"} → ${ids.length}`;
}
