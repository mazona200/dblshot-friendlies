import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSettings } from "./data";
import type { CompanyAlert } from "./prefs";
import { sendPush } from "./push";

export type Tone = "info" | "good" | "bad" | "action";

export async function notify(userIds: (number | null | undefined)[], n: { title: string; body?: string; href?: string; tone?: Tone }) {
  const ids = [...new Set(userIds.filter((x): x is number => typeof x === "number"))];
  if (!ids.length) return;
  const db = await getDb();
  await db.insert(schema.notifications).values(ids.map((userId) => ({ userId, title: n.title, body: n.body ?? null, href: n.href ?? null, tone: n.tone ?? "info" })));
  // Sent before the action returns: background work after the response can be cut off on Vercel.
  await sendPush(ids, { title: n.title, body: n.body, href: n.href });
}

/** False when an admin turned this kind off for the whole company. */
export const alertOn = async (k: CompanyAlert) => !(await getSettings()).alertsOff.includes(k);

export async function unreadCount(userId: number) {
  const db = await getDb();
  const rows = await db
    .select({ id: schema.notifications.id })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), isNull(schema.notifications.readAt)))
    .limit(100);
  return rows.length;
}

export async function recentNotifications(userId: number, limit = 60) {
  const db = await getDb();
  return db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, userId))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(limit);
}

/** Active HR people: they handle punch fixes. */
export async function hrIds() {
  const db = await getDb();
  const rows = await db.select({ id: schema.users.id, isHr: schema.users.isHr, active: schema.users.active }).from(schema.users);
  return rows.filter((r) => r.active && r.isHr).map((r) => r.id);
}
