import { createHash, randomBytes } from "node:crypto";
export * from "./auth-core";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";

const COOKIE = "dbl_session";
const SESSION_DAYS = 30;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  const db = await getDb();
  await db.insert(schema.sessions).values({ id: sha256(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, sha256(token)));
  }
  jar.delete(COOKIE);
}

export async function currentSessionId() {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? sha256(token) : null;
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.id, sha256(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  const u = rows[0]?.user;
  if (!u || !u.active || !u.approved) return null;
  return u;
});

export async function requireUser(opts: { allowMustChange?: boolean } = {}) {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  if (u.mustChangePassword && !opts.allowMustChange) redirect("/change-password");
  return u;
}

// ---- roles ----
/** CEO, HR and admins see everyone's requests, attendance and payroll. */
export const seesEveryone = (u: User) => u.isAdmin || u.isCeo || u.isHr || u.isOwner;
/** HR and admins: every employee's requests, and anyone's meeting room booking. */
export const runsHr = (u: Pick<User, "isHr" | "isAdmin">) => u.isHr || u.isAdmin;
export const roleLabel = (u: Pick<User, "isAdmin" | "isCeo" | "isHr"> & { isOwner?: boolean; isIntern?: boolean }) =>
  u.isOwner ? "Owner" : u.isCeo ? "CEO" : u.isHr ? "HR" : u.isAdmin ? "Admin" : u.isIntern ? "Intern" : "Team";
/** False for the owner and anyone marked "no attendance": they never punch in and aren't counted. */
export const tracksAttendance = (u: Pick<User, "isOwner" | "noAttendance">) => !u.isOwner && !u.noAttendance;
