// Mood check-in, office quotes and birthday wishes.
import { and, desc, eq, gte, inArray, like } from "drizzle-orm";
import { getDb, schema } from "@/db";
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

/** The office quote to add to today's notification: the most-voted quote from the last 7 days that hasn't been sent before. */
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
