// Mood check-in, quote of the day, birthday wishes and monthly awards.
import { and, desc, eq, gte, inArray, like, lt, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { tracksAttendance } from "./auth";
import { getSettings, lateBy } from "./data";
import { addDays, cairoMinutes, cairoStamp, periodBounds, periodOf, shiftMonth } from "./time";
import type { AwardKind } from "./extras-shared";
export * from "./extras-shared";

// ---------------- mood ----------------
/** Today's team mood. Everyone sees the average and how many answered; `rows` is for HR only. */
export async function moodToday(day: string, meId: number) {
  const db = await getDb();
  const rows = await db.select().from(schema.moods).where(eq(schema.moods.workDate, day));
  const avg = rows.length ? rows.reduce((a, r) => a + r.mood, 0) / rows.length : null;
  return { mine: rows.find((r) => r.userId === meId)?.mood ?? null, avg, count: rows.length, rows };
}

// ---------------- quotes ----------------
export type QuoteView = { id: number; text: string; saidById: number | null; authorId: number | null; votes: number; mine: boolean; createdAt: Date };

/** Quotes from the last 30 days with their votes, best first (newest wins a tie). */
export async function recentQuotes(meId: number, days = 30): Promise<QuoteView[]> {
  const db = await getDb();
  const since = new Date(Date.now() - days * 86_400_000);
  const qs = await db.select().from(schema.quotes).where(gte(schema.quotes.createdAt, since)).orderBy(desc(schema.quotes.createdAt)).limit(60);
  if (!qs.length) return [];
  const votes = await db.select().from(schema.quoteVotes).where(inArray(schema.quoteVotes.quoteId, qs.map((q) => q.id)));
  return qs
    .map((q) => ({ id: q.id, text: q.text, saidById: q.saidById, authorId: q.authorId, createdAt: q.createdAt,
      votes: votes.filter((v) => v.quoteId === q.id).length, mine: votes.some((v) => v.quoteId === q.id && v.userId === meId) }))
    .sort((a, b) => b.votes - a.votes || b.createdAt.getTime() - a.createdAt.getTime());
}

/** The quote of the day: the one sent to everyone today, else the most-voted one from the last 7 days. */
export const quoteOfDay = (qs: QuoteView[], sentId: number | null = null) =>
  (sentId ? qs.find((q) => q.id === sentId) : null) ?? qs.find((q) => Date.now() - q.createdAt.getTime() < 7 * 86_400_000) ?? null;

/** The quote pushed to everyone today, if any (recorded as `qod-pick:<day>:<id>`). */
export async function sentQuoteToday(day: string): Promise<number | null> {
  const db = await getDb();
  const [r] = await db.select({ key: schema.sentAlerts.key }).from(schema.sentAlerts).where(like(schema.sentAlerts.key, `qod-pick:${day}:%`)).limit(1);
  return r ? Number(r.key.split(":")[2]) : null;
}

/** Today's quote to send: the most-voted quote from the last 7 days that hasn't been sent before. */
export async function nextQuoteToSend() {
  const db = await getDb();
  const qs = await recentQuotes(0, 7);
  if (!qs.length) return null;
  const sent = new Set((await db.select({ key: schema.sentAlerts.key }).from(schema.sentAlerts).where(like(schema.sentAlerts.key, "qod-pick:%")))
    .map((r) => Number(r.key.split(":")[2])));
  return qs.find((q) => !sent.has(q.id)) ?? null;
}

// ---------------- birthday wishes ----------------
export async function wishesFor(toIds: number[], year: number) {
  if (!toIds.length) return [];
  const db = await getDb();
  return db.select().from(schema.wishes).where(and(inArray(schema.wishes.toId, toIds), eq(schema.wishes.year, year))).orderBy(desc(schema.wishes.createdAt));
}

// ---------------- monthly awards ----------------
export async function awardsFor(month: string) {
  const db = await getDb();
  return db.select().from(schema.awards).where(eq(schema.awards.month, month));
}

export async function awardsOf(userId: number) {
  const db = await getDb();
  return db.select().from(schema.awards).where(eq(schema.awards.userId, userId)).orderBy(desc(schema.awards.month));
}

/** The latest closed period (21st to 20th) that has awards (only looks back two). */
export async function latestAwards(today: string) {
  const current = periodOf(today);
  for (const m of [shiftMonth(current, -1), shiftMonth(current, -2)]) {
    const rows = await awardsFor(m);
    if (rows.length) return { month: m, rows };
  }
  return null;
}

const fmtClockMin = (m: number) => {
  const h = Math.floor(m / 60), mm = Math.round(m % 60);
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(mm).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};
const fmtMins = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`);

/** Works out the winners of a period (21st to 20th, named by the month it ends in) from punches and kudos. Needs at least 5 office days for the arrival awards. */
export async function computeAwards(month: string, people: User[]) {
  const db = await getDb();
  const s = await getSettings();
  const { from, to } = periodBounds(month);
  const prev = periodBounds(shiftMonth(month, -1));
  const tracked = people.filter((p) => p.active && p.approved && tracksAttendance(p));
  const ids = tracked.map((p) => p.id);
  const punches = ids.length
    ? await db.select().from(schema.punches).where(and(inArray(schema.punches.userId, ids), gte(schema.punches.workDate, prev.from), lte(schema.punches.workDate, to)))
    : [];

  type Day = { first: (typeof punches)[number]; lastOut: Date | null };
  const days = new Map<string, Day>(); // `${user}:${date}`
  for (const p of punches) {
    const k = `${p.userId}:${p.workDate}`;
    const d = days.get(k);
    if (!d) days.set(k, { first: p, lastOut: p.outAt });
    else {
      if (p.inAt < d.first.inAt) d.first = p;
      if (p.outAt && (!d.lastOut || p.outAt > d.lastOut)) d.lastOut = p.outAt;
    }
  }
  const stats = tracked.map((u) => {
    let arrivals = 0, arrDays = 0, outs = 0, outDays = 0, late = 0, latePrev = 0;
    for (const [k, d] of days) {
      const [uid, date] = k.split(":");
      if (Number(uid) !== u.id) continue;
      const mins = lateBy(d.first.inAt, s, u);
      if (date >= from && date <= to) {
        late += mins;
        if (d.first.inPlace !== "home") { arrivals += cairoMinutes(d.first.inAt); arrDays++; }
        if (d.lastOut) { outs += cairoMinutes(d.lastOut); outDays++; }
      } else latePrev += mins;
    }
    return { u, avgIn: arrDays >= 5 ? arrivals / arrDays : null, avgOut: outDays >= 5 ? outs / outDays : null, late, latePrev };
  });

  const out: { kind: AwardKind; userId: number; detail: string }[] = [];
  const bird = stats.filter((x) => x.avgIn != null).sort((a, b) => a.avgIn! - b.avgIn!)[0];
  if (bird) out.push({ kind: "early-bird", userId: bird.u.id, detail: `Arrived around ${fmtClockMin(bird.avgIn!)} on average` });
  const owl = stats.filter((x) => x.avgOut != null && x.u.id !== bird?.u.id).sort((a, b) => b.avgOut! - a.avgOut!)[0];
  if (owl) out.push({ kind: "night-owl", userId: owl.u.id, detail: `Left around ${fmtClockMin(owl.avgOut!)} on average` });
  const better = stats.filter((x) => x.latePrev - x.late >= 30).sort((a, b) => (b.latePrev - b.late) - (a.latePrev - a.late))[0];
  if (better) out.push({ kind: "improved", userId: better.u.id, detail: `${fmtMins(better.latePrev - better.late)} less late than the month before` });

  const kudos = await db.select({ toId: schema.kudos.toId }).from(schema.kudos)
    .where(and(gte(schema.kudos.createdAt, cairoStamp(from, "00:00")), lt(schema.kudos.createdAt, cairoStamp(addDays(to, 1), "00:00"))));
  const counts = new Map<number, number>();
  for (const k of kudos) if (people.some((p) => p.id === k.toId && p.active)) counts.set(k.toId, (counts.get(k.toId) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top) out.push({ kind: "kudos", userId: top[0], detail: `${top[1]} kudos received` });
  return out;
}
