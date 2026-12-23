import { and, asc, desc, eq, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { activeUsers } from "./data";
import { DOCUMENT_WARN_DAYS } from "./desk-shared";
import { addDays } from "./time";

/** HR and admins decide letters, write the handbook and keep the equipment list. */
export const runsDesk = (u: Pick<User, "isHr" | "isAdmin">) => u.isHr || u.isAdmin;

/** Who hears about a new letter request: HR, or the admins if nobody else is HR. Never the person asking. */
export async function letterDeciders(askerId: number): Promise<number[]> {
  const others = (await activeUsers()).filter((p) => p.id !== askerId);
  const hr = others.filter((p) => p.isHr);
  return (hr.length ? hr : others.filter((p) => p.isAdmin)).map((p) => p.id);
}

/** Letters waiting for this person's decision (nobody decides their own). */
export async function lettersWaiting(u: User) {
  if (!runsDesk(u)) return [];
  const db = await getDb();
  return db.select().from(schema.letters).where(and(eq(schema.letters.status, "pending"), ne(schema.letters.userId, u.id))).orderBy(asc(schema.letters.createdAt));
}
export async function lettersOf(userId: number) {
  const db = await getDb();
  return db.select().from(schema.letters).where(eq(schema.letters.userId, userId)).orderBy(desc(schema.letters.createdAt)).limit(20);
}
export async function lettersIssued() {
  const db = await getDb();
  return db.select().from(schema.letters).where(eq(schema.letters.status, "approved")).orderBy(desc(schema.letters.decidedAt)).limit(30);
}

export async function handbookTopics() {
  const db = await getDb();
  return db.select().from(schema.handbookTopics).orderBy(asc(schema.handbookTopics.id));
}

export async function equipmentList(holderId?: number) {
  const db = await getDb();
  return db.select().from(schema.equipment).where(holderId ? eq(schema.equipment.holderId, holderId) : undefined).orderBy(asc(schema.equipment.holderName), asc(schema.equipment.kind), asc(schema.equipment.name));
}
export const equipmentToReturn = async (userId: number) => (await equipmentList(userId)).filter((e) => e.mustReturn);

/** Contract, probation and ID end dates of people still at Dblshot, soonest first. For HR and admins only. */
export async function documentDates() {
  const db = await getDb();
  const rows = await db.select({ doc: schema.documentDates, user: schema.users }).from(schema.documentDates)
    .innerJoin(schema.users, eq(schema.documentDates.userId, schema.users.id)).where(eq(schema.users.active, true)).orderBy(asc(schema.documentDates.endsOn), asc(schema.documentDates.id));
  return rows;
}
/** The ones to warn HR about: from a month before until the day itself. */
export const documentsEnding = async (today: string) => (await documentDates()).filter(({ doc }) => doc.endsOn >= today && doc.endsOn <= addDays(today, DOCUMENT_WARN_DAYS));
