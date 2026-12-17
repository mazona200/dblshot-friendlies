import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";

/** A profile photo. Signed-in people only; the URL carries a version so browsers can keep it. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return new Response("Not allowed", { status: 401 });
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [a] = await db.select().from(schema.userAvatars).where(eq(schema.userAvatars.userId, id)).limit(1);
  if (!a) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(a.data, "base64")), {
    headers: { "Content-Type": a.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
