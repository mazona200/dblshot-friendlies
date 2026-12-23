"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getSettings, usersById } from "@/lib/data";
import { runsDesk } from "@/lib/desk";
import { notify } from "@/lib/notify";
import { roomBookingsBetween } from "@/lib/room";
import { ROOM_DAYS, roomHours, roomProblem } from "@/lib/room-shared";
import { addDays, cairoDate, cairoMinutes, clock12, fmtDate, isRealDay } from "@/lib/time";
import type { ActionState } from "./actions";

const done = (ok: string): ActionState => {
  revalidatePath("/room");
  return { ok, at: Date.now() };
};
const fail = (error: string): ActionState => {
  revalidatePath("/room"); // someone else may have changed the day meanwhile
  return { error, at: Date.now() };
};
const span = (b: { startMin: number; endMin: number }) => `${clock12(b.startMin)} to ${clock12(b.endMin)}`;
/** The database refused it because the room is already taken then. */
const isOverlap = (e: unknown) => [e, (e as { cause?: unknown })?.cause].some((x) => (x as { code?: string })?.code === "23P01");

export async function bookRoom(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const date = String(fd.get("date") ?? "");
  const slot = { startMin: Number(fd.get("start") || NaN), endMin: Number(fd.get("start") || NaN) + Number(fd.get("length") || NaN) };
  if (!isRealDay(date)) return fail("Pick a day.");
  const now = new Date(), today = cairoDate(now);
  const problem = roomProblem(date, slot, { today, last: addDays(today, ROOM_DAYS - 1), minute: cairoMinutes(now) }, roomHours(await getSettings()));
  if (problem) return fail(problem);
  const taken = async () => {
    const hit = (await roomBookingsBetween(date, date)).find((b) => b.startMin < slot.endMin && b.endMin > slot.startMin);
    if (!hit) return null;
    const who = hit.userId === u.id ? "You already" : `${(await usersById()).get(hit.userId)?.name ?? "Someone"} already`;
    return `${who} booked ${span(hit)}. Pick another time.`;
  };
  const clash = await taken();
  if (clash) return fail(clash);
  const db = await getDb();
  try {
    await db.insert(schema.roomBookings).values({ userId: u.id, date, ...slot, title: String(fd.get("title") ?? "").trim().replace(/\s+/g, " ").slice(0, 80) || null });
  } catch (e) {
    if (!isOverlap(e)) throw e;
    return fail((await taken()) ?? "Someone just booked that time. Pick another one.");
  }
  return done(`Booked: ${date === today ? "today" : fmtDate(date)}, ${span(slot)}.`);
}

/** Cancels a booking that hasn't started, or ends one that's running so the room is free again. */
export async function cancelRoom(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = Number(fd.get("id"));
  if (!Number.isInteger(id) || id < 1 || id > 2147483647) return fail("Missing booking.");
  const db = await getDb();
  const [b] = await db.select().from(schema.roomBookings).where(eq(schema.roomBookings.id, id)).limit(1);
  if (!b) return fail("That booking was already cancelled.");
  if (b.userId !== u.id && !runsDesk(u)) return fail("Only the person who booked it, or HR, can cancel this.");
  const now = new Date(), today = cairoDate(now), minute = cairoMinutes(now);
  if (b.date < today || (b.date === today && b.endMin <= minute)) return fail("That meeting is already over.");
  const running = b.date === today && b.startMin < minute;
  if (running) await db.update(schema.roomBookings).set({ endMin: minute }).where(eq(schema.roomBookings.id, id));
  else await db.delete(schema.roomBookings).where(eq(schema.roomBookings.id, id));
  if (b.userId !== u.id) await notify([b.userId], { title: "Your meeting room booking was cancelled", body: `${u.name} cancelled ${fmtDate(b.date)}, ${span(b)}.`, href: "/room", tone: "bad" });
  return done(running ? "Done. The room is free now." : "Booking cancelled.");
}
