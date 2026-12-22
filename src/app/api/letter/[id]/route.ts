import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { runsDesk } from "@/lib/desk";
import { letterRef } from "@/lib/desk-shared";
import { letterPdf } from "@/lib/letter-pdf";

/** An approved employment letter as a PDF. Private: only the employee it's about, HR and admins. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return new Response("Not allowed", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [l] = await db.select().from(schema.letters).where(eq(schema.letters.id, id)).limit(1);
  if (!l || l.status !== "approved" || !l.content || (l.userId !== me.id && !runsDesk(me))) return new Response("Not found", { status: 404 });
  const pdf = await letterPdf(l.content, l.addressedTo, letterRef(l));
  const name = l.content.name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "employee";
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${new URL(req.url).searchParams.has("download") ? "attachment" : "inline"}; filename="employment-letter-${name}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
