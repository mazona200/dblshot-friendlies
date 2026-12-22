"use server";

import { revalidatePath } from "next/cache";
import { and, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser, tracksAttendance } from "@/lib/auth";
import { activeUsers, getCeo, getSettings } from "@/lib/data";
import { notify } from "@/lib/notify";
import { KUDOS_EMOJI, earlyLeaveUsed } from "@/lib/social";
import { addDays, cairoDate, fmtDate, fmtDuration, isISO, isWorkingDay, periodBounds, periodOf } from "@/lib/time";
import { rulesFor } from "@/lib/schedule";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => {
  const n = Number(str(fd, k));
  return Number.isInteger(n) ? n : null;
};
const done = (ok: string): ActionState => {
  revalidatePath("/", "layout");
  return { ok, at: Date.now() };
};
const fail = (error: string): ActionState => ({ error, at: Date.now() });
const isBoss = (u: { isAdmin: boolean; isHr: boolean; isCeo: boolean }) => u.isAdmin || u.isHr || u.isCeo;

// ---------------- birthday ----------------
export async function saveMyBirthday(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const b = str(fd, "birthday");
  if (b && (!isISO(b) || b < "1940-01-01" || b > cairoDate())) return fail("Pick a valid birthday.");
  const db = await getDb();
  await db.update(schema.users).set({ birthday: b || null }).where(eq(schema.users.id, u.id));
  return done(b ? "Birthday saved. The team will celebrate with you 🎂" : "Birthday removed.");
}

// ---------------- kudos ----------------
export async function sendKudos(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const to = int(fd, "to");
  const message = str(fd, "message").slice(0, 280);
  const emoji = (KUDOS_EMOJI as readonly string[]).includes(str(fd, "emoji")) ? str(fd, "emoji") : "🙌";
  if (!to) return fail("Pick who you're thanking.");
  if (to === u.id) return fail("Kudos are for someone else. You're great too, though.");
  if (!message) return fail("Say what they did.");
  const people = await activeUsers();
  const them = people.find((p) => p.id === to);
  if (!them) return fail("That person isn't on the team any more.");
  const db = await getDb();
  await db.insert(schema.kudos).values({ fromId: u.id, toId: to, emoji, message });
  await notify([to], { title: `${emoji} Kudos from ${u.name.split(" ")[0]}`, body: message.slice(0, 140), href: "/announcements#kudos", tone: "good" });
  return done(`Kudos sent to ${them.name.split(" ")[0]}.`);
}

export async function deleteKudos(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "id");
  if (!id) return fail("Missing kudos.");
  const db = await getDb();
  const [k] = await db.select().from(schema.kudos).where(eq(schema.kudos.id, id)).limit(1);
  if (!k) return fail("Already removed.");
  if (k.fromId !== u.id && !isBoss(u)) return fail("Only the sender or HR can remove this.");
  await db.delete(schema.kudos).where(eq(schema.kudos.id, id));
  return done("Removed.");
}

// ---------------- polls ----------------
export async function createPoll(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const question = str(fd, "question").slice(0, 160);
  const options = [...new Set(str(fd, "options").split("\n").map((o) => o.trim().slice(0, 80)).filter(Boolean))].slice(0, 8);
  const closesOn = str(fd, "closesOn");
  if (!question) return fail("Write the question.");
  if (options.length < 2) return fail("Add at least two options, one per line.");
  if (closesOn && (!isISO(closesOn) || closesOn < cairoDate() || closesOn > addDays(cairoDate(), 90))) return fail("Pick a closing date in the next 90 days, or leave it empty.");
  const db = await getDb();
  await db.insert(schema.polls).values({ authorId: u.id, question, options, closesOn: closesOn || null });
  if (fd.get("notify") === "on") {
    const everyone = (await activeUsers()).map((p) => p.id).filter((id) => id !== u.id);
    await notify(everyone, { title: `🗳️ ${u.name.split(" ")[0]} asks: ${question}`, body: options.join(" · ").slice(0, 140), href: "/announcements#polls", tone: "action" });
  }
  return done("Poll posted.");
}

export async function votePoll(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "poll"), option = int(fd, "option");
  if (!id || option == null) return fail("Pick an option.");
  const db = await getDb();
  const [p] = await db.select().from(schema.polls).where(eq(schema.polls.id, id)).limit(1);
  if (!p) return fail("That poll was removed.");
  if (p.closed || (p.closesOn && p.closesOn < cairoDate())) return fail("This poll is closed.");
  if (option < 0 || option >= p.options.length) return fail("Pick an option.");
  await db.insert(schema.pollVotes).values({ pollId: id, userId: u.id, option })
    .onConflictDoUpdate({ target: [schema.pollVotes.pollId, schema.pollVotes.userId], set: { option, createdAt: new Date() } });
  return done(`Voted: ${p.options[option]}`);
}

async function ownPoll(fd: FormData) {
  const u = await requireUser();
  const id = int(fd, "poll");
  if (!id) return { error: "Missing poll." } as const;
  const db = await getDb();
  const [p] = await db.select().from(schema.polls).where(eq(schema.polls.id, id)).limit(1);
  if (!p) return { error: "That poll was removed." } as const;
  if (p.authorId !== u.id && !isBoss(u)) return { error: "Only the person who asked, or HR, can do that." } as const;
  return { db, p } as const;
}

export async function closePoll(_: ActionState, fd: FormData): Promise<ActionState> {
  const r = await ownPoll(fd);
  if ("error" in r) return fail(r.error!);
  await r.db.update(schema.polls).set({ closed: !r.p.closed }).where(eq(schema.polls.id, r.p.id));
  return done(r.p.closed ? "Poll reopened." : "Poll closed.");
}

export async function deletePoll(_: ActionState, fd: FormData): Promise<ActionState> {
  const r = await ownPoll(fd);
  if ("error" in r) return fail(r.error!);
  await r.db.delete(schema.polls).where(eq(schema.polls.id, r.p.id));
  return done("Poll deleted.");
}

// ---------------- early leave ----------------
/**
 * Ask for part of the monthly allowance (2 hours by default) to leave early or arrive late on a day.
 * The CEO approves it; once approved, that much short time (early) or late time (late) is forgiven that day.
 * The allowance runs from the 21st to the 20th, like the rest of attendance.
 */
export async function takeEarlyLeave(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!tracksAttendance(u)) return fail("Your attendance isn't tracked, so you don't need this.");
  const s = await getSettings();
  const day = str(fd, "date") || cairoDate();
  const minutes = int(fd, "minutes");
  const note = str(fd, "note").slice(0, 200) || null;
  const kind = str(fd, "kind") === "late" ? "late" : "early";
  const today = cairoDate();
  const { from } = periodBounds(periodOf(today));
  if (!isISO(day) || day < from || day > addDays(today, 31)) return fail("Pick a day from this period (since the 21st) or the next few weeks.");
  if (!isWorkingDay(day, rulesFor(s, u))) return fail("That's not a working day for you.");
  if (!minutes || minutes < 15 || minutes % 15) return fail("Pick how long, in steps of 15 minutes.");
  const used = await earlyLeaveUsed(u.id, day);
  const existing = used.rows.find((r) => r.workDate === day && r.kind === kind);
  const left = s.earlyLeaveMinutes - used.minutes + (existing && existing.status !== "declined" ? existing.minutes : 0);
  if (minutes > left) return fail(left > 0 ? `You have ${fmtDuration(left)} left of your monthly allowance.` : "You've used your whole allowance until the 20th.");
  const db = await getDb();
  // The CEO's own early leave needs nobody's approval.
  const status = u.isCeo ? "approved" : "pending";
  const decidedAt = u.isCeo ? new Date() : null;
  if (existing) await db.update(schema.earlyLeaves).set({ minutes, note, status, decidedAt }).where(eq(schema.earlyLeaves.id, existing.id));
  else await db.insert(schema.earlyLeaves).values({ userId: u.id, workDate: day, minutes, note, kind, status, decidedAt });
  const when = day === today ? "today" : `on ${fmtDate(day, { year: undefined })}`;
  const what = kind === "late" ? `arrive ${fmtDuration(minutes)} late` : `leave ${fmtDuration(minutes)} early`;
  if (u.isCeo) return done(`Saved: ${what} ${when}.`);
  const ceo = await getCeo();
  if (ceo) {
    await notify([ceo.id], { title: `${kind === "late" ? "⏰" : "🚪"} ${u.name.split(" ")[0]} wants to ${what} ${when}`, body: note ?? "From their monthly 2-hour allowance. Approve or decline it.", href: "/approvals", tone: "info" });
  }
  return done(`Sent to the CEO: ${what} ${when}. You'll get a notification when it's decided.`);
}

/** CEO: approve or decline an early-leave request. */
export async function decideEarlyLeave(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!u.isCeo) return fail("Only the CEO approves these requests.");
  const id = int(fd, "id");
  const approve = str(fd, "action") === "approved";
  if (!id) return fail("Missing early leave.");
  const db = await getDb();
  const [r] = await db.select().from(schema.earlyLeaves).where(and(eq(schema.earlyLeaves.id, id), eq(schema.earlyLeaves.status, "pending"))).limit(1);
  if (!r) return fail("This was already decided or cancelled.");
  await db.update(schema.earlyLeaves).set({ status: approve ? "approved" : "declined", decidedAt: new Date() }).where(eq(schema.earlyLeaves.id, id));
  const when = r.workDate === cairoDate() ? "today" : `on ${fmtDate(r.workDate, { year: undefined })}`;
  const late = r.kind === "late";
  const name = late ? "Late arrival" : "Early leave";
  await notify([r.userId], approve
    ? { title: `✅ ${name} approved`, body: late ? `You can arrive ${fmtDuration(r.minutes)} late ${when}.` : `You can leave ${fmtDuration(r.minutes)} early ${when}.`, href: "/", tone: "good" }
    : { title: `${name} declined`, body: `Your ${fmtDuration(r.minutes)} ${late ? "late arrival" : "early leave"} ${when} wasn't approved. The time is back in your allowance.`, href: "/", tone: "bad" });
  return done(approve ? "Approved." : "Declined.");
}

export async function cancelEarlyLeave(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "id");
  if (!id) return fail("Missing early leave.");
  const db = await getDb();
  const [r] = await db.select().from(schema.earlyLeaves)
    .where(and(eq(schema.earlyLeaves.id, id), eq(schema.earlyLeaves.userId, u.id), lte(schema.earlyLeaves.workDate, addDays(cairoDate(), 62)))).limit(1);
  if (!r || (r.workDate < cairoDate() && r.status !== "declined")) return fail("Only today's or future early leave can be cancelled.");
  await db.delete(schema.earlyLeaves).where(eq(schema.earlyLeaves.id, id));
  return done(r.status === "declined" ? "Removed." : `${r.kind === "late" ? "Late arrival" : "Early leave"} cancelled. The time is back in your allowance.`);
}

// ---------------- calendar reminders ----------------
export async function addReminder(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const title = str(fd, "title").slice(0, 120);
  const note = str(fd, "note").slice(0, 500) || null;
  const day = str(fd, "date");
  const time = str(fd, "time") || null;
  const everyone = fd.get("everyone") === "on" && isBoss(u);
  if (!title) return fail("Give the reminder a title.");
  if (!isISO(day) || day < addDays(cairoDate(), -1) || day > addDays(cairoDate(), 730)) return fail("Pick a date from today up to two years ahead.");
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return fail("Pick a valid time.");
  const db = await getDb();
  await db.insert(schema.reminders).values({ userId: u.id, title, note, date: day, time, everyone });
  if (everyone) {
    const ids = (await activeUsers()).map((p) => p.id).filter((id) => id !== u.id);
    await notify(ids, { title: `🗓️ ${title}`, body: `${fmtDate(day)}${time ? ` at ${time}` : ""} · added to the team calendar by ${u.name.split(" ")[0]}`, href: `/calendar?month=${day.slice(0, 7)}` });
  }
  return done(`Reminder added for ${fmtDate(day)}${time ? ` at ${time}` : ""}.`);
}

export async function deleteReminder(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "id");
  if (!id) return fail("Reminder not found.");
  const db = await getDb();
  const [r] = await db.select().from(schema.reminders).where(eq(schema.reminders.id, id)).limit(1);
  if (!r || (r.userId !== u.id && !(r.everyone && isBoss(u)))) return fail("You can only remove your own reminders.");
  await db.delete(schema.reminders).where(eq(schema.reminders.id, id));
  return done("Reminder removed.");
}
