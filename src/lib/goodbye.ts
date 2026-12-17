import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSettings, requestsInRange } from "./data";
import { addDays, cairoDate, isWorkingDay, toT } from "./time";

const dayName = (d: string, withDate: boolean) =>
  new Date(toT(d)).toLocaleDateString("en-GB", withDate ? { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" } : { weekday: "long", timeZone: "UTC" });

/**
 * What to say on punch-out. A normal day: the usual line. Before a weekend, a public holiday or
 * the person's own approved time off: a warm goodbye that says when we'll see them again.
 */
export async function punchOutMessage(userId: number, usual: string, name?: string): Promise<string> {
  const today = cairoDate();
  const s = await getSettings();
  const leaves = (await requestsInRange(addDays(today, 1), addDays(today, 45), ["approved"]))
    .filter((r) => r.userId === userId && r.type !== "wfh" && !r.half);
  const onLeave = (d: string) => leaves.some((r) => r.startDate <= d && r.endDate >= d);

  let next = "";
  const gap: string[] = [];
  for (let i = 1; i <= 45; i++) {
    const d = addDays(today, i);
    if (isWorkingDay(d, s) && !onLeave(d)) { next = d; break; }
    gap.push(d);
  }
  if (!gap.length || !next) return usual;

  if (!name) {
    const db = await getDb();
    const [u] = await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
    name = u?.name;
  }
  const first = (name ?? "").trim().split(/\s+/)[0];
  const you = first ? `, ${first[0].toUpperCase()}${first.slice(1)}` : "";
  const when = dayName(next, gap.length >= 6);
  const holidays = [...new Set(gap.flatMap((d) => s.holidays.filter((h) => h.date === d).map((h) => h.name.trim())).filter(Boolean))];

  if (holidays.length) {
    return `Punched out. Thank you for everything today${you} 💛 Happy ${holidays.join(" and ")} to you and your family. Rest well, stay safe, and see you ${when}!`;
  }
  if (gap.some(onLeave)) {
    return `Punched out. Enjoy your time off${you} 💛 Rest well, stay safe, and see you ${when}!`;
  }
  return `Punched out. Thank you for this week${you} 💛 Have a lovely weekend, rest well and stay safe. See you ${when}!`;
}
