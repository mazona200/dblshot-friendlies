"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { activeUsers, getSettings } from "@/lib/data";
import { letterDeciders, runsDesk } from "@/lib/desk";
import { DOCUMENT_WARN_DAYS, DOCUMENTS, documentKind, EQUIPMENT, equipmentKind, printable } from "@/lib/desk-shared";
import { notify } from "@/lib/notify";
import { addDays, cairoDate, fmtDate, isISO, isRealDay } from "@/lib/time";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);
const line = (fd: FormData, k: string, max: number) => str(fd, k, max).replace(/\s+/g, " ");
const int = (fd: FormData, k: string) => {
  const n = Number(fd.get(k) || NaN);
  return Number.isInteger(n) && n > 0 && n <= 2147483647 ? n : null;
};
const done = (ok: string): ActionState => {
  revalidatePath("/", "layout");
  return { ok, at: Date.now() };
};
const fail = (error: string): ActionState => ({ error, at: Date.now() });
const ENGLISH = "The letter is in English, so write this in English letters:";

async function requireDesk() {
  const u = await requireUser();
  if (!runsDesk(u)) redirect("/desk");
  return u;
}

// ---------------- letters ----------------
export async function askLetter(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const addressedTo = line(fd, "addressedTo", 120) || null;
  if (addressedTo && !printable(addressedTo)) return fail(`${ENGLISH} who it's for.`);
  const db = await getDb();
  const open = await db.select({ id: schema.letters.id }).from(schema.letters).where(and(eq(schema.letters.userId, u.id), eq(schema.letters.status, "pending")));
  if (open.length >= 3) return fail("You already have 3 letters waiting for HR.");
  await db.insert(schema.letters).values({ userId: u.id, addressedTo, note: str(fd, "note", 300) || null });
  await notify(await letterDeciders(u.id), { title: `${u.name} needs an employment letter`, body: addressedTo ? `For ${addressedTo}` : "To whom it may concern", href: "/desk?tab=letters", tone: "action" });
  return done("Sent to HR. You'll get a notification when it's ready.");
}

export async function cancelLetter(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = int(fd, "id");
  if (!id) return fail("Missing letter.");
  const db = await getDb();
  const rows = await db.update(schema.letters).set({ status: "cancelled" })
    .where(and(eq(schema.letters.id, id), eq(schema.letters.userId, u.id), eq(schema.letters.status, "pending"))).returning({ id: schema.letters.id });
  return rows.length ? done("Letter request cancelled.") : fail("HR already answered this one.");
}

export async function decideLetter(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireDesk();
  const id = int(fd, "id");
  const action = str(fd, "action", 20);
  if (!id || (action !== "approved" && action !== "rejected")) return fail("Pick approve or decline.");
  const db = await getDb();
  const [l] = await db.select().from(schema.letters).where(eq(schema.letters.id, id)).limit(1);
  if (!l || l.status !== "pending") return fail("This letter was already answered.");
  if (l.userId === u.id) return fail("Someone else in HR has to approve your own letter.");
  const comment = str(fd, "comment", 300) || null;

  let content: typeof l.content = null;
  if (action === "approved") {
    const [p] = await db.select({ isIntern: schema.users.isIntern }).from(schema.users).where(eq(schema.users.id, l.userId)).limit(1);
    const s = await getSettings();
    const name = line(fd, "name", 100), title = line(fd, "title", 100), startDate = str(fd, "startDate", 10);
    const company = s.companyName ?? "Dblshot", address = s.companyAddress ?? "", contact = s.companyContact ?? "";
    if (!name || !title) return fail("Fill in the name and job title for the letter.");
    if (!isISO(startDate) || Number.isNaN(Date.parse(startDate)) || startDate > cairoDate()) return fail("Pick the day they started. It can't be in the future.");
    if (!printable(name)) return fail(`${ENGLISH} the name.`);
    if (!printable(title)) return fail(`${ENGLISH} the job title.`);
    content = { name, title, startDate, intern: !!p?.isIntern, company, address, contact, approvedBy: printable(u.name) ? u.name : "HR", issuedOn: cairoDate() };
  }
  const rows = await db.update(schema.letters).set({ status: action, comment, content, decidedBy: u.id, decidedAt: new Date() })
    .where(and(eq(schema.letters.id, id), eq(schema.letters.status, "pending"))).returning({ id: schema.letters.id });
  if (!rows.length) return fail("This letter was already answered.");
  await notify([l.userId], action === "approved"
    ? { title: "📄 Your employment letter is ready", body: comment ?? "Download the PDF from the HR desk.", href: "/desk?tab=letters", tone: "good" }
    : { title: "Your letter request was declined", body: comment ?? "Ask HR for the details.", href: "/desk?tab=letters", tone: "bad" });
  return done(action === "approved" ? "Approved. They can download the PDF now." : "Declined.");
}

export async function saveCompany(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const companyName = line(fd, "companyName", 120) || null, companyAddress = line(fd, "companyAddress", 200) || null, companyContact = line(fd, "companyContact", 160) || null;
  if (![companyName, companyAddress, companyContact].every((t) => printable(t ?? ""))) return fail(`${ENGLISH} the company details.`);
  const db = await getDb();
  await db.update(schema.settings).set({ companyName, companyAddress, companyContact }).where(eq(schema.settings.id, 1));
  return done("Saved. New letters will use these details.");
}

// ---------------- handbook ----------------
export async function saveTopic(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const id = int(fd, "id");
  const title = line(fd, "title", 80), body = str(fd, "body", 4000);
  if (!title || !body) return fail("Write a title and the text.");
  const db = await getDb();
  if (!id) await db.insert(schema.handbookTopics).values({ title, body });
  else {
    const rows = await db.update(schema.handbookTopics).set({ title, body, updatedAt: new Date() }).where(eq(schema.handbookTopics.id, id)).returning({ id: schema.handbookTopics.id });
    if (!rows.length) return fail("That topic was removed.");
  }
  return done(id ? "Topic saved." : "Topic added to the handbook.");
}

export async function deleteTopic(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const id = int(fd, "id");
  if (!id) return fail("Missing topic.");
  const db = await getDb();
  await db.delete(schema.handbookTopics).where(eq(schema.handbookTopics.id, id));
  return done("Topic removed.");
}

// ---------------- equipment ----------------
export async function saveEquipment(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireDesk();
  const id = int(fd, "id");
  const kind = equipmentKind(str(fd, "kind", 20));
  const name = line(fd, "name", 80);
  if (!name) return fail("Write what it is, e.g. MacBook Pro 14.");
  const db = await getDb();
  const [old] = id ? await db.select().from(schema.equipment).where(eq(schema.equipment.id, id)).limit(1) : [];
  if (id && !old) return fail("That item was removed.");
  const details = { kind, name, serial: line(fd, "serial", 80) || null, note: line(fd, "note", 200) || null, mustReturn: fd.get("mustReturn") === "on" };

  // "keep": still with someone who has left, so they aren't in the list of people to pick.
  const pick = str(fd, "holder", 12);
  let holder: { holderId: number | null; holderName: string | null; givenOn: string | null } | null = null;
  if (pick !== "keep") {
    const p = pick ? (await activeUsers()).find((x) => x.id === Number(pick)) : null;
    if (pick && !p) return fail("Pick someone on the team.");
    if (p?.id !== old?.holderId || (!p && old?.holderName)) holder = { holderId: p?.id ?? null, holderName: p?.name ?? null, givenOn: p ? cairoDate() : null };
  }
  if (old) await db.update(schema.equipment).set({ ...details, ...holder }).where(eq(schema.equipment.id, old.id));
  else await db.insert(schema.equipment).values({ ...details, ...holder });
  if (holder?.holderId && holder.holderId !== u.id) await notify([holder.holderId], { title: `${EQUIPMENT[kind].emoji} ${name} is now under your name`, body: "See your equipment in the HR desk.", href: "/desk?tab=equipment", tone: "info" });
  return done(old ? "Saved." : holder?.holderName ? `Added. ${holder.holderName} has it.` : "Added to storage.");
}

export async function returnEquipment(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const id = int(fd, "id");
  if (!id) return fail("Missing item.");
  const db = await getDb();
  await db.update(schema.equipment).set({ holderId: null, holderName: null, givenOn: null }).where(eq(schema.equipment.id, id));
  return done("Marked as returned. It's in storage now.");
}

export async function deleteEquipment(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const id = int(fd, "id");
  if (!id) return fail("Missing item.");
  const db = await getDb();
  await db.delete(schema.equipment).where(eq(schema.equipment.id, id));
  return done("Removed from the list.");
}

// ---------------- document end dates ----------------
export async function saveDocumentDate(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const id = int(fd, "id"), userId = int(fd, "userId");
  const kind = documentKind(str(fd, "kind", 20)), endsOn = str(fd, "endsOn", 10), note = line(fd, "note", 200) || null;
  const person = (await activeUsers()).find((p) => p.id === userId);
  if (!person) return fail("Pick someone on the team.");
  if (!isRealDay(endsOn) || endsOn < "2000-01-01" || endsOn > "2100-01-01") return fail("Pick the end date.");
  const db = await getDb();
  const same = await db.select().from(schema.documentDates).where(and(eq(schema.documentDates.userId, person.id), eq(schema.documentDates.kind, kind)));
  const twin = kind === "other" ? undefined : same.find((d) => d.id !== id);
  if (twin) return fail(`${person.name}'s ${DOCUMENTS[kind].what} is already here (${fmtDate(twin.endsOn, { year: "numeric" })}). Edit that one instead.`);
  const row = { userId: person.id, kind, endsOn, note };
  if (!id) await db.insert(schema.documentDates).values(row);
  else {
    const rows = await db.update(schema.documentDates).set(row).where(eq(schema.documentDates.id, id)).returning({ id: schema.documentDates.id });
    if (!rows.length) return fail("That date was removed.");
  }
  const today = cairoDate();
  return done(endsOn < today ? "Saved. This date has already passed." : endsOn <= addDays(today, DOCUMENT_WARN_DAYS) ? "Saved. It ends within a month, so HR gets the alert on the next working morning." : "Saved. HR gets an alert a month before.");
}

export async function deleteDocumentDate(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireDesk();
  const id = int(fd, "id");
  if (!id) return fail("Missing date.");
  const db = await getDb();
  await db.delete(schema.documentDates).where(eq(schema.documentDates.id, id));
  return done("Date removed.");
}
