import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addDays, cairoDate, toT } from "./time";

/** Week runs Sunday to Saturday (Cairo). */
export function weekRange(today = cairoDate()) {
  const start = addDays(today, -new Date(toT(today)).getUTCDay());
  return { from: start, to: addDays(start, 6) };
}

export async function activeHuntItems() {
  const db = await getDb();
  return db.select().from(schema.huntItems).where(eq(schema.huntItems.active, true)).orderBy(asc(schema.huntItems.createdAt));
}
export async function allHuntItems() {
  const db = await getDb();
  return db.select().from(schema.huntItems).orderBy(desc(schema.huntItems.active), asc(schema.huntItems.createdAt));
}

/** Which active items this person already found this round. */
export async function myFinds(userId: number) {
  const db = await getDb();
  return db.select().from(schema.huntFinds).where(eq(schema.huntFinds.userId, userId));
}

/** Points per person this week: hunt finds + games. */
export async function weeklyPoints() {
  const { from, to } = weekRange();
  const db = await getDb();
  const startTs = new Date(`${from}T00:00:00+02:00`);
  const endTs = new Date(`${addDays(to, 1)}T00:00:00+02:00`);
  const [finds, games] = await Promise.all([
    db.select({ userId: schema.huntFinds.userId, points: schema.huntFinds.points }).from(schema.huntFinds)
      .where(and(gte(schema.huntFinds.foundAt, startTs), lte(schema.huntFinds.foundAt, endTs))),
    db.select({ userId: schema.gameScores.userId, points: schema.gameScores.points }).from(schema.gameScores)
      .where(and(gte(schema.gameScores.playedOn, from), lte(schema.gameScores.playedOn, to))),
  ]);
  const totals = new Map<number, number>();
  for (const r of [...finds, ...games]) totals.set(r.userId, (totals.get(r.userId) ?? 0) + r.points);
  return [...totals.entries()].map(([userId, points]) => ({ userId, points })).sort((a, b) => b.points - a.points);
}

export async function gamesToday(userId: number) {
  const db = await getDb();
  return db.select().from(schema.gameScores).where(and(eq(schema.gameScores.userId, userId), eq(schema.gameScores.playedOn, cairoDate())));
}

/** Small summary for the home page card. */
export async function breakroomSummary(userId: number) {
  const [items, finds, board] = await Promise.all([activeHuntItems(), myFinds(userId), weeklyPoints()]);
  const found = items.filter((i) => finds.some((f) => f.itemId === i.id && f.round === i.round));
  const rank = board.findIndex((b) => b.userId === userId);
  return {
    left: items.length - found.length,
    total: items.length,
    nextClue: items.find((i) => !found.includes(i))?.clue ?? null,
    points: rank >= 0 ? board[rank].points : 0,
    rank: rank >= 0 ? rank + 1 : null,
    players: board.length,
  };
}



/** Best score per game for one person, and how many they played today. */
export async function myGameStats(userId: number) {
  const db = await getDb();
  const rows = await db.select().from(schema.gameScores).where(eq(schema.gameScores.userId, userId));
  const today = cairoDate();
  const best = new Map<string, number>();
  const playsToday = new Map<string, number>();
  let scoringToday = 0;
  for (const r of rows) {
    best.set(r.game, Math.max(best.get(r.game) ?? -1, r.score));
    if (r.playedOn === today) { playsToday.set(r.game, (playsToday.get(r.game) ?? 0) + 1); if (r.points > 0) scoringToday++; }
  }
  return { best, playsToday, scoringToday };
}

/** Top score per game this week, with who holds it. */
export async function weeklyChampions() {
  const { from, to } = weekRange();
  const db = await getDb();
  const rows = await db.select().from(schema.gameScores).where(and(gte(schema.gameScores.playedOn, from), lte(schema.gameScores.playedOn, to)));
  const top = new Map<string, { userId: number; score: number }>();
  for (const r of rows) { const t = top.get(r.game); if (!t || r.score > t.score) top.set(r.game, { userId: r.userId, score: r.score }); }
  return top;
}

/** Which days this week the person took part (any game or hunt find). Sunday first. */
export async function myWeekDays(userId: number) {
  const { from, to } = weekRange();
  const db = await getDb();
  const games = await db.select({ d: schema.gameScores.playedOn }).from(schema.gameScores)
    .where(and(eq(schema.gameScores.userId, userId), gte(schema.gameScores.playedOn, from), lte(schema.gameScores.playedOn, to)));
  const finds = await db.select({ at: schema.huntFinds.foundAt }).from(schema.huntFinds).where(eq(schema.huntFinds.userId, userId));
  const days = new Set(games.map((g) => g.d));
  for (const f of finds) { const d = cairoDate(f.at); if (d >= from && d <= to) days.add(d); }
  return Array.from({ length: 7 }, (_, i) => days.has(addDays(from, i)));
}
