// Team life: birthdays and work anniversaries, kudos, polls and the monthly early-leave allowance.
import { and, asc, desc, eq, gte, inArray, lte, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Poll, User } from "@/db/schema";
import { activeUsers } from "./data";
import { addDays, cairoDate, periodBounds, periodOf } from "./time";

// ---------------- birthdays & anniversaries ----------------
export type Celebration = {
  user: User;
  kind: "birthday" | "anniversary";
  date: string; // the day it falls on this time (YYYY-MM-DD)
  years?: number; // anniversaries only
  inDays: number;
};

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** The next time a yearly date (only month and day matter) falls on or after `from`. Feb 29 falls on Feb 28 in other years. */
function nextOccurrence(md: string, from: string): string {
  const y = Number(from.slice(0, 4));
  const on = (yr: number) => (md === "02-29" && !isLeap(yr) ? `${yr}-02-28` : `${yr}-${md}`);
  const d = on(y);
  return d >= from ? d : on(y + 1);
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000);

/** Birthdays and work anniversaries from today through `ahead` days, soonest first. */
export function celebrationsFrom(people: User[], today: string = cairoDate(), ahead = 14): Celebration[] {
  const out: Celebration[] = [];
  for (const u of people) {
    if (u.birthday) {
      const date = nextOccurrence(u.birthday.slice(5), today);
      const inDays = daysBetween(today, date);
      if (inDays <= ahead) out.push({ user: u, kind: "birthday", date, inDays });
    }
    if (u.startDate) {
      const date = nextOccurrence(u.startDate.slice(5), today);
      const years = Number(date.slice(0, 4)) - Number(u.startDate.slice(0, 4));
      const inDays = daysBetween(today, date);
      if (years >= 1 && inDays <= ahead) out.push({ user: u, kind: "anniversary", date, years, inDays });
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.user.name.localeCompare(b.user.name));
}

export async function celebrations(ahead = 14) {
  return celebrationsFrom((await activeUsers()).filter((u) => u.approved), cairoDate(), ahead);
}

// ---------------- kudos ----------------
export const KUDOS_EMOJI = ["🙌", "🎉", "💪", "🚀", "❤️", "🧠", "☕", "🏆"] as const;

export async function recentKudos(limit = 30) {
  const db = await getDb();
  return db.select().from(schema.kudos).orderBy(desc(schema.kudos.createdAt)).limit(limit);
}

// ---------------- polls ----------------
export type PollView = Poll & { counts: number[]; total: number; mine: number | null; open: boolean; voters: number[][] };

/** Polls with their vote counts and the viewer's own vote. Open polls first, then the latest. */
export async function pollsFor(userId: number, limit = 20): Promise<PollView[]> {
  const db = await getDb();
  const polls = await db.select().from(schema.polls).orderBy(desc(schema.polls.createdAt)).limit(limit);
  if (!polls.length) return [];
  const votes = await db.select().from(schema.pollVotes).where(inArray(schema.pollVotes.pollId, polls.map((p) => p.id)));
  const today = cairoDate();
  return polls
    .map((p) => {
      const mine = votes.filter((v) => v.pollId === p.id);
      const counts = p.options.map((_, i) => mine.filter((v) => v.option === i).length);
      const voters = p.options.map((_, i) => mine.filter((v) => v.option === i).map((v) => v.userId));
      return {
        ...p,
        counts,
        voters,
        total: mine.length,
        mine: mine.find((v) => v.userId === userId)?.option ?? null,
        open: !p.closed && (!p.closesOn || p.closesOn >= today),
      };
    })
    .sort((a, b) => Number(b.open) - Number(a.open));
}

// ---------------- early leave ----------------
/**
 * A person's early leave in the month containing `day`. `minutes` counts waiting and approved
 * requests (so nobody can ask for more than the allowance); declined ones are listed but free.
 */
export async function earlyLeaveUsed(userId: number, day: string = cairoDate()) {
  const { from, to } = periodBounds(periodOf(day));
  const db = await getDb();
  const rows = await db.select().from(schema.earlyLeaves)
    .where(and(eq(schema.earlyLeaves.userId, userId), gte(schema.earlyLeaves.workDate, from), lte(schema.earlyLeaves.workDate, to)));
  return { rows, minutes: rows.filter((r) => r.status !== "declined").reduce((a, r) => a + r.minutes, 0) };
}

/** Approved early-leave and late-arrival minutes per day, for one person's rows. */
export function excusesOf(rows: { workDate: string; minutes: number; status: string; kind: string }[]) {
  const ok = rows.filter((r) => r.status === "approved");
  return {
    early: new Map(ok.filter((r) => r.kind !== "late").map((r) => [r.workDate, r.minutes])),
    late: new Map(ok.filter((r) => r.kind === "late").map((r) => [r.workDate, r.minutes])),
  };
}

/** Everyone's early leave in a date range. Payroll and attendance only forgive approved time, so that's the default. */
export async function earlyLeavesInRange(from: string, to: string, all = false) {
  const db = await getDb();
  const conds = [gte(schema.earlyLeaves.workDate, from), lte(schema.earlyLeaves.workDate, to)];
  if (!all) conds.push(eq(schema.earlyLeaves.status, "approved"));
  return db.select().from(schema.earlyLeaves).where(and(...conds));
}

/** Early leave waiting for the CEO, oldest first. */
export async function pendingEarlyLeaves() {
  const db = await getDb();
  return db.select().from(schema.earlyLeaves).where(eq(schema.earlyLeaves.status, "pending")).orderBy(asc(schema.earlyLeaves.createdAt));
}


/** Reminders someone sees between two dates: their own, plus the ones shared with everyone. */
export async function remindersFor(userId: number, from: string, to: string) {
  const db = await getDb();
  return db.select().from(schema.reminders)
    .where(and(gte(schema.reminders.date, from), lte(schema.reminders.date, to), or(eq(schema.reminders.userId, userId), eq(schema.reminders.everyone, true))))
    .orderBy(asc(schema.reminders.date), asc(schema.reminders.time));
}
