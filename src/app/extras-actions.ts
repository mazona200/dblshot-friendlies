"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { activeUsers } from "@/lib/data";
import { notify } from "@/lib/notify";
import { cairoDate } from "@/lib/time";
import { WISH_EMOJI } from "@/lib/extras-shared";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const int = (fd: FormData, k: string) => {
  const n = Number(str(fd, k));
  return Number.isInteger(n) ? n : null;
};
const done = (ok: string): ActionState => {
  revalidatePath("/", "layout");
  return { ok, at: Date.now() };
};
const fail = (error: string): ActionState => ({ error, at: Date.now() });

// ---------------- phone (team directory) ----------------
export async function saveMyPhone(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const raw = str(fd, "phone").replace(/[\s()-]/g, "");
  if (raw && !/^\+?\d{8,15}$/.test(raw)) return fail("Use a number like 01012345678 or +201012345678.");
  const db = await getDb();
  await db.update(schema.users).set({ phone: raw || null }).where(eq(schema.users.id, u.id));
  return done(raw ? "Number saved. Teammates can now call or WhatsApp you from the directory." : "Number removed from the directory.");
}

// ---------------- mood ----------------
const MOOD_REPLY = ["", "😴 Coffee first. Hang in there.", "😐 Noted. Hope it picks up.", "🙂 Nice. Have a good one.", "🔥 Let's go!"];

export async function setMood(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const mood = int(fd, "mood");
  if (!mood || mood < 1 || mood > 4) return fail("Pick how you feel.");
  const db = await getDb();
  await db.insert(schema.moods).values({ userId: u.id, workDate: cairoDate(), mood })
    .onConflictDoUpdate({ target: [schema.moods.userId, schema.moods.workDate], set: { mood, createdAt: new Date() } });
  return done(MOOD_REPLY[mood]);
}

// ---------------- quotes ----------------
export async function addQuote(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const text = str(fd, "text").replace(/^["“”']+|["“”']+$/g, "").slice(0, 240);
  const saidBy = int(fd, "saidBy");
  if (text.length < 3) return fail("Write what they said.");
  if (!saidBy) return fail("Pick who said it.");
  const people = await activeUsers();
  if (!people.some((p) => p.id === saidBy)) return fail("Pick someone on the team.");
  const db = await getDb();
  const [q] = await db.insert(schema.quotes).values({ authorId: u.id, saidById: saidBy, text }).returning();
  await db.insert(schema.quoteVotes).values({ quoteId: q.id, userId: u.id }).onConflictDoNothing();
  return done("Quote added. Now get people to vote for it 😄");
}

export async function voteQuote(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "id");
  if (!id) return fail("Missing quote.");
  const db = await getDb();
  const removed = await db.delete(schema.quoteVotes).where(and(eq(schema.quoteVotes.quoteId, id), eq(schema.quoteVotes.userId, u.id))).returning();
  if (!removed.length) await db.insert(schema.quoteVotes).values({ quoteId: id, userId: u.id }).onConflictDoNothing();
  return done(removed.length ? "Vote removed." : "😂 Voted.");
}

export async function deleteQuote(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "id");
  if (!id) return fail("Missing quote.");
  const db = await getDb();
  const [q] = await db.select().from(schema.quotes).where(eq(schema.quotes.id, id)).limit(1);
  if (!q) return fail("Already removed.");
  // The person who added it, the person quoted, or admins/HR can take it down.
  if (q.authorId !== u.id && q.saidById !== u.id && !u.isAdmin && !u.isHr) return fail("Only the person who added it, the person quoted, or HR can remove it.");
  await db.delete(schema.quotes).where(eq(schema.quotes.id, id));
  return done("Quote removed.");
}

// ---------------- birthday wishes ----------------

export async function sendWish(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const to = int(fd, "to");
  const message = str(fd, "message").slice(0, 200);
  const emoji = WISH_EMOJI.includes(str(fd, "emoji")) ? str(fd, "emoji") : "🎂";
  if (!to || to === u.id) return fail("Pick whose birthday it is.");
  if (!message) return fail("Write a wish.");
  const them = (await activeUsers()).find((p) => p.id === to);
  const today = cairoDate();
  // Allowed on the birthday and the two days after, for people who were off.
  const md = them?.birthday?.slice(5);
  const ok = md && [0, 1, 2].some((n) => new Date(Date.parse(today + "T00:00:00Z") - n * 86_400_000).toISOString().slice(5, 10) === md);
  if (!them || !ok) return fail("Wishes open on their birthday.");
  const db = await getDb();
  const year = Number(today.slice(0, 4));
  const [row] = await db.insert(schema.wishes).values({ toId: to, fromId: u.id, year, emoji, message })
    .onConflictDoUpdate({ target: [schema.wishes.toId, schema.wishes.fromId, schema.wishes.year], set: { message, emoji, createdAt: new Date() } }).returning();
  if (row) await notify([to], { title: `${emoji} ${u.name.split(" ")[0]} left you a birthday wish`, body: message.slice(0, 140), href: "/#wishes", tone: "good" });
  return done(`Wish sent to ${them.name.split(" ")[0]} 🎉`);
}
