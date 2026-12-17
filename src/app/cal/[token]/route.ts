import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildCalendar } from "@/lib/ics";
import { addDays, cairoDate } from "@/lib/time";
import { getSettings } from "@/lib/data";
import { remindersFor } from "@/lib/social";

export const dynamic = "force-dynamic";

/**
 * A person's private calendar feed: /cal/<secret>.ics
 * Their time off and work-from-home days, their reminders (and ones shared with everyone) and public holidays, for Apple, Google or Outlook Calendar to subscribe to.
 * The secret in the link is the only login, so it never shows anyone else's data and can be reset.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/i, "");
  if (!/^[\w-]{20,80}$/.test(token)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [u] = await db.select({ id: schema.users.id, name: schema.users.name, active: schema.users.active }).from(schema.users).where(eq(schema.users.calendarToken, token)).limit(1);
  if (!u || !u.active) return new Response("Not found", { status: 404 });
  const since = addDays(cairoDate(), -120);
  const reqs = await db.select().from(schema.leaveRequests)
    .where(and(eq(schema.leaveRequests.userId, u.id), inArray(schema.leaveRequests.status, ["approved", "pending_manager", "pending_ceo"]), gte(schema.leaveRequests.endDate, since)))
    .orderBy(desc(schema.leaveRequests.startDate));
  const host = new URL(req.url).host;
  const [reminders, s] = await Promise.all([remindersFor(u.id, since, addDays(cairoDate(), 730)), getSettings()]);
  const holidays = s.holidays.filter((h) => h.date >= since);
  return new Response(buildCalendar("Friendlies", reqs, host, { reminders, holidays }), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="friendlies.ics"', "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
