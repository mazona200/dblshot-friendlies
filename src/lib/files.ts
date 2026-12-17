import { and, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";

export const PHOTO_MAX = 600 * 1024; // the browser shrinks photos to ~256 px first, so real ones are ~20–60 KB
export const DOC_MAX = 3.5 * 1024 * 1024; // under Vercel's 4.5 MB request limit
export const PHOTO_TYPES = ["image/webp", "image/jpeg", "image/png"];
export const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];

/** URL of someone's profile photo (changes when they upload a new one), or null for initials. */
export const avatarUrl = (u: Pick<User, "id" | "avatarVersion">) => (u.avatarVersion > 0 ? `/api/avatar/${u.id}?v=${u.avatarVersion}` : null);

export type DocMeta = { requestId: number; filename: string; size: number; mime: string };

/** Which of these requests have a document (metadata only, never the file). */
export async function documentsFor(requestIds: number[]): Promise<Map<number, DocMeta>> {
  if (!requestIds.length) return new Map();
  const db = await getDb();
  const rows = await db
    .select({ requestId: schema.requestDocuments.requestId, filename: schema.requestDocuments.filename, size: schema.requestDocuments.size, mime: schema.requestDocuments.mime })
    .from(schema.requestDocuments)
    .where(inArray(schema.requestDocuments.requestId, requestIds));
  return new Map(rows.map((r) => [r.requestId, r]));
}

export async function documentFor(requestId: number) {
  const db = await getDb();
  const [d] = await db.select().from(schema.requestDocuments).where(eq(schema.requestDocuments.requestId, requestId)).limit(1);
  return d ?? null;
}

/** Read an uploaded File into base64 after checking type and size. */
export async function readUpload(f: FormDataEntryValue | null, types: string[], max: number): Promise<{ ok: true; mime: string; data: string; size: number; name: string } | { ok: false; error: string } | null> {
  if (!f || typeof f === "string" || f.size === 0) return null;
  const mime = (f.type || "").toLowerCase();
  if (!types.includes(mime)) return { ok: false, error: "That file type isn't supported. Use a photo (JPG, PNG) or a PDF." };
  if (f.size > max) return { ok: false, error: `That file is too big. The limit is ${(max / 1024 / 1024).toFixed(1)} MB.` };
  const buf = Buffer.from(await f.arrayBuffer());
  return { ok: true, mime, data: buf.toString("base64"), size: f.size, name: (f.name || "document").slice(0, 120) };
}

void and;
