import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { buildCalendar } from "@/lib/ics";

export const dynamic = "force-dynamic";

/** One request as an .ics file ("Add to calendar"): /cal/<secret>/<request id>.ics */
export async function GET(req: Request, { params }: { params: Promise<{ token: string; id: string }> }) {
  const { token, id: rawId } = await params;
  const id = Number(rawId.replace(/\.ics$/i, ""));
  if (!/^[\w-]{20,80}$/.test(token) || !Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [u] = await db.select({ id: schema.users.id, active: schema.users.active }).from(schema.users).where(eq(schema.users.calendarToken, token)).limit(1);
  if (!u || !u.active) return new Response("Not found", { status: 404 });
  const [r] = await db.select().from(schema.leaveRequests).where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.userId, u.id))).limit(1);
  if (!r || r.status === "rejected" || r.status === "cancelled") return new Response("Not found", { status: 404 });
  const host = new URL(req.url).host;
  return new Response(buildCalendar("Friendlies", [r], host), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="friendlies-${r.startDate}.ics"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
