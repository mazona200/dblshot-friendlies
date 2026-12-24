"use server";

import { revalidatePath } from "next/cache";
import { and, eq, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser, tracksAttendance } from "@/lib/auth";
import { activeUsers, getCeo, getSettings } from "@/lib/data";
import { notify } from "@/lib/notify";
import { earlyLeaveUsed } from "@/lib/social";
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
  // Asking again replaces a waiting or approved request; a declined one stays in the history.
  const existing = used.rows.find((r) => r.workDate === day && r.kind === kind && r.status !== "declined");
  const left = s.earlyLeaveMinutes - used.minutes + (existing?.minutes ?? 0);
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
  const saved = await db.update(schema.earlyLeaves).set({ status: approve ? "approved" : "declined", decidedAt: new Date() })
    .where(and(eq(schema.earlyLeaves.id, id), eq(schema.earlyLeaves.status, "pending"))).returning({ id: schema.earlyLeaves.id });
  if (!saved.length) return fail("This was already decided or cancelled.");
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
  if (!r || r.workDate < cairoDate() || (r.status !== "pending" && r.status !== "approved")) return fail("Only today's or future requests can be cancelled.");
  // Kept, not deleted, so HR's request history stays complete.
  await db.update(schema.earlyLeaves).set({ status: "cancelled", cancelledAt: new Date() }).where(eq(schema.earlyLeaves.id, id));
  return done(`${r.kind === "late" ? "Late arrival" : "Early leave"} cancelled. The time is back in your allowance.`);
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
