import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser, seesEveryone } from "@/lib/auth";
import { documentFor } from "@/lib/files";

/**
 * The document on a request (e.g. a sick note). Private: only the employee who sent it,
 * HR, the CEO and admins. Managers don't see their team's medical documents.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return new Response("Not allowed", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [r] = await db.select({ userId: schema.leaveRequests.userId }).from(schema.leaveRequests).where(eq(schema.leaveRequests.id, id)).limit(1);
  if (!r || (r.userId !== me.id && !seesEveryone(me))) return new Response("Not found", { status: 404 });
  const d = await documentFor(id);
  if (!d) return new Response("Not found", { status: 404 });
  const download = new URL(req.url).searchParams.has("download");
  const safeName = d.filename.replace(/[^\w.\- ]+/g, "_");
  return new Response(new Uint8Array(Buffer.from(d.data, "base64")), {
    headers: {
      "Content-Type": d.mime,
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
