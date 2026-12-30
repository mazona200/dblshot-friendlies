"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, eq, gte, inArray, isNull, lte, ne, sql } from "drizzle-orm";
import { parseTeams, teamsOf } from "@/lib/teams";
import { punchOutMessage } from "@/lib/goodbye";
import { punchInMessage } from "@/lib/greeting";
import { getDb, schema } from "@/db";
import {
  checkPassword,
  createSession,
  currentSessionId,
  destroySession,
  dummyCheck,
  hashPassword,
  normalizeUsername,
  passwordProblem,
  requireUser,
  seesEveryone,
  tracksAttendance,
  getCurrentUser,
  tempPassword,
  normalizeEmail,
  validWorkEmail,
  usernameFromEmail,
} from "@/lib/auth";
import { getCeo, getSettings, openPunch, placeFor as gpsPlace, rangeCheck, wfhApproved } from "@/lib/data";
import { clientIp, onOfficeNetwork } from "@/lib/ip";
import { newKioskKey, newKioskSecret, verifyQrToken } from "@/lib/qr";
import { cairoTime } from "@/lib/time";
import { CASUAL_IN_A_ROW, CASUAL_ROW_ERROR, casualRun, LEAVE_TYPES, leaveTypeOf, MAX_PICKED, spansOf, type Span } from "@/lib/leave";
import { parsePlan, planFor, rulesFor, type WeekSchedule } from "@/lib/schedule";
import { COMPANY_ALERTS, normalizePrefs } from "@/lib/prefs";
import { isWorkingDay as isWorkingDayISO } from "@/lib/time";
import { addDays as addDaysISO, cairoDate, cairoStamp, countWorkingDays, DAY, fmtRange, isISO, isRealDay, toT } from "@/lib/time";
import { alertOn, hrIds, notify } from "@/lib/notify";
import { APNS_PREFIX, FCM_PREFIX, sendPush } from "@/lib/push";
import { DOC_MAX, DOC_TYPES, PHOTO_MAX, PHOTO_TYPES, readUpload } from "@/lib/files";
import type { LeaveRequest } from "@/db/schema";

export type ActionState = { ok?: string; error?: string; secret?: string; at?: number; go?: string } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const done = (ok: string, extra: Partial<NonNullable<ActionState>> = {}): ActionState => {
  revalidatePath("/", "layout");
  return { ok, at: Date.now(), ...extra };
};
const fail = (error: string): ActionState => ({ error, at: Date.now() });
async function freeUsername(base: string) {
  const db = await getDb();
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}${i + 1}`;
    const hit = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.username, candidate)).limit(1);
    if (!hit.length) return candidate;
  }
  return `${base}${Date.now() % 10000}`;
}
async function emailTaken(email: string, exceptId?: number) {
  const db = await getDb();
  const hit = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  return hit.length > 0 && hit[0].id !== exceptId;
}
const EMAIL_RULE = "Use your Dblshot work email, ending in @dblshot.co.";

const what = (r: Pick<LeaveRequest, "type" | "startDate" | "endDate">) =>
  `${LEAVE_TYPES[leaveTypeOf(r.type)].label.toLowerCase()} · ${fmtRange(r.startDate, r.endDate)}`;

// ---------------- auth ----------------
export async function login(_: ActionState, fd: FormData): Promise<ActionState> {
  const id = normalizeUsername(str(fd, "username"));
  const password = String(fd.get("password") ?? "");
  if (!id || !password) return fail("Enter your work email (or username) and password.");
  const db = await getDb();
  const [u] = await db.select().from(schema.users).where(id.includes("@") ? eq(schema.users.email, id) : eq(schema.users.username, id)).limit(1);
  if (!u || !u.active) {
    await dummyCheck(password);
    return fail("Wrong email or password.");
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) {
    const mins = Math.ceil((u.lockedUntil.getTime() - Date.now()) / 60000);
    return fail(`Too many wrong attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}, or ask HR to reset your password.`);
  }
  const ok = await checkPassword(password, u.passwordHash);
  if (!ok) {
    const failed = u.failedLogins + 1;
    await db
      .update(schema.users)
      .set({ failedLogins: failed >= 5 ? 0 : failed, lockedUntil: failed >= 5 ? new Date(Date.now() + 15 * 60000) : null })
      .where(eq(schema.users.id, u.id));
    return fail("Wrong email or password.");
  }
  if (!u.approved) return fail("Your account is waiting for approval. You can log in as soon as an admin approves it.");
  await db.update(schema.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, u.id));
  await createSession(u.id);
  // Full page load on the client (see LoginForm): a router redirect could reuse a stale prefetched page.
  const next = str(fd, "next");
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return { ok: "in", at: Date.now(), go: u.mustChangePassword ? "/change-password" : safeNext };
}

export async function logout(fd?: FormData) {
  // Phone app: stop this phone getting the person's notifications after they log out.
  const device = fd ? String(fd.get("device") ?? "") : "";
  const u = device.startsWith(FCM_PREFIX) || device.startsWith(APNS_PREFIX) ? await getCurrentUser() : null;
  if (u) {
    const db = await getDb();
    await db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.endpoint, device), eq(schema.pushSubscriptions.userId, u.id)));
  }
  await destroySession();
  redirect("/login");
}

export async function changePassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser({ allowMustChange: true });
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (!(await checkPassword(current, u.passwordHash))) return fail("Your current password is wrong.");
  const problem = passwordProblem(next);
  if (problem) return fail(problem);
  if (next !== confirm) return fail("The two new passwords don't match.");
  if (next === current) return fail("Pick a password different from the current one.");
  const db = await getDb();
  await db.update(schema.users).set({ passwordHash: await hashPassword(next), mustChangePassword: false }).where(eq(schema.users.id, u.id));
  // sign out other devices
  const sid = await currentSessionId();
  if (sid) await db.delete(schema.sessions).where(and(eq(schema.sessions.userId, u.id), ne(schema.sessions.id, sid)));
  revalidatePath("/", "layout");
  return { ok: "Password saved.", at: Date.now(), go: "/" };
}

// ---------------- punches ----------------
function readLocation(fd: FormData) {
  const lat = num(fd, "lat"), lng = num(fd, "lng"), acc = num(fd, "acc");
  const err = String(fd.get("locErr") ?? "") as LocErr;
  const native = fd.get("native") === "1";
  const pwa = String(fd.get("pwa") ?? "") as Pwa;
  if (lat == null || lng == null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { lat: null, lng: null, acc: null, err, native, pwa };
  return { lat, lng, acc };
}
type LocErr = "" | "denied" | "timeout" | "unsupported";
/** The installed Home Screen web app, which keeps its own location permission apart from the browser. */
type Pwa = "" | "ios" | "android";

/** Tell people exactly what to fix when their phone didn't give us a location. */
function noLocationHelp(err: LocErr | undefined, native: boolean | undefined, verb: "in" | "out", pwa?: Pwa) {
  if (err === "denied" && pwa === "ios") {
    return `Your iPhone is blocking location for the Friendlies Home Screen app. 1) Settings → Apps → Safari → Location (under "Settings for Websites") → choose Ask or Allow, not Deny. 2) Settings → Privacy & Security → Location Services → Safari Websites → While Using the App, with Precise Location on. 3) Swipe Friendlies closed, open it again and tap Allow. Still blocked? Delete the icon and add it again from Safari (Share → Add to Home Screen). Until then you can punch ${verb} from Safari.`;
  }
  if (err === "denied" && pwa === "android") {
    return `The Friendlies app on your Home Screen is blocked from using location. Press and hold its icon → App info → Permissions → Location → Allow (with precise location on), then punch ${verb} again.`;
  }
  if (err === "denied") {
    return native
      ? `Friendlies isn't allowed to use your location. Open your phone's Settings → Apps → Friendlies → Location, choose "Allow while using the app" with precise location on, then punch ${verb} again.`
      : `Your browser is blocking location for Friendlies. iPhone: Settings → Privacy & Security → Location Services → Safari Websites → "While Using the App", then in Safari tap "aA" → Website Settings → Location → Allow. Android Chrome: tap the icon left of the address → Permissions → Location → Allow. Then punch ${verb} again.`;
  }
  if (err === "timeout") return `Your phone couldn't find your location in time. Check Location is on with precise location, step near a window, and punch ${verb} again.`;
  return `Turn on location for Friendlies so we can check you're at the office, then punch ${verb} again.`;
}

/**
 * "Only inside the office range": returns the message to show when this punch isn't allowed, or null.
 * Approved work-from-home days are exempt. The phone reports its own location, so this stops honest
 * mistakes and casual cheating, not a determined person faking GPS.
 */
const NO_PUNCH = "You don't punch in. Your attendance isn't tracked.";

async function locationBlock(userId: number, day: string, loc: { lat: number | null; lng: number | null; acc: number | null; err?: LocErr; native?: boolean; pwa?: Pwa }, s: Awaited<ReturnType<typeof getSettings>>, verb: "in" | "out"): Promise<string | null> {
  if (!s.enforceLocation) return null;
  if (await wfhApproved(userId, day)) return null;
  const r = rangeCheck(loc.lat, loc.lng, loc.acc, s);
  if (r.ok) return null;
  // Backup: on the office network counts as at the office, even when the phone gives no location.
  if (await onOfficeNetwork(s)) return null;
  if (r.reason === "no-office") return "The office location isn't set yet. Ask an admin.";
  if (r.reason === "no-location") return noLocationHelp(loc.err, loc.native, verb, loc.pwa);
  const far = r.meters! >= 1000 ? `${(r.meters! / 1000).toFixed(1)} km` : `${r.meters} m`;
  return `You're about ${far} from the office. You can punch ${verb} within ${r.limit} m.`;
}

/** Where a punch happened: GPS first, then the office network as a backup ("wifi"). */
async function placeFor(lat: number | null, lng: number | null, acc: number | null, s: Awaited<ReturnType<typeof getSettings>>) {
  const p = gpsPlace(lat, lng, acc, s);
  if (p === "office") return p;
  return (await onOfficeNetwork(s)) ? "wifi" : p;
}

export async function punchIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!tracksAttendance(u)) return fail(NO_PUNCH);
  const s = await getSettings();
  const today = cairoDate();
  const open = await openPunch(u.id);
  if (open && open.workDate === today) return fail("You're already punched in.");
  if (s.requireQr && !(await wfhApproved(u.id, today))) return fail("Scan the QR code on the office screen to punch in.");
  const loc = readLocation(fd);
  const blocked = await locationBlock(u.id, today, loc, s, "in");
  if (blocked) return fail(blocked);
  const db = await getDb();
  await db.insert(schema.punches).values({
    userId: u.id,
    workDate: today,
    inAt: new Date(),
    inPlace: await placeFor(loc.lat, loc.lng, loc.acc, s),
    inLat: loc.lat,
    inLng: loc.lng,
  });
  return done(await punchInMessage(u.id, u.name));
}

/**
 * Auto punch-in: the app is open and the person just entered the office zone on a working day.
 * Only counts a real office location (GPS in range or the office Wi-Fi), never a guess.
 * Quiet on failure: the client ignores errors and the normal button stays.
 */
export async function autoPunchIn(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!tracksAttendance(u) || !normalizePrefs(u.prefs).autoPunch) return fail("off");
  const s = await getSettings();
  const today = cairoDate();
  const plan = planFor(u, today);
  if (s.requireQr || plan.mode !== "office" || !isWorkingDayISO(today, rulesFor(s, u))) return fail("not today");
  const db = await getDb();
  const todays = await db.select({ id: schema.punches.id }).from(schema.punches).where(and(eq(schema.punches.userId, u.id), eq(schema.punches.workDate, today))).limit(1);
  if (todays.length) return fail("already");
  const onLeave = await db.select({ id: schema.leaveRequests.id }).from(schema.leaveRequests)
    .where(and(eq(schema.leaveRequests.userId, u.id), eq(schema.leaveRequests.status, "approved"), lte(schema.leaveRequests.startDate, today), gte(schema.leaveRequests.endDate, today))).limit(1);
  if (onLeave.length) return fail("on leave");
  const loc = readLocation(fd);
  const place = rangeCheck(loc.lat, loc.lng, loc.acc, s).ok ? "office" : (await onOfficeNetwork(s)) ? "wifi" : null;
  if (!place) return fail("not at the office");
  await db.insert(schema.punches).values({ userId: u.id, workDate: today, inAt: new Date(), inPlace: place, inLat: loc.lat, inLng: loc.lng });
  return done(`🤖 Auto punched in.\n${await punchInMessage(u.id, u.name)}`);
}

/**
 * Punch in or out from home: no location, no office QR, no range check.
 * Allowed any day; the punch is marked "home" so HR sees it on Attendance and in Leek wa el 3aleek.
 */
/** You punch out the same way you punched in: home with home, office with office. */
const IN_FROM_HOME = "You punched in from home, so punch out from home too. Use “Punch out from home”.";
const IN_AT_OFFICE = "You punched in at the office, so punch out at the office too.";

export async function punchFromHome(_: ActionState, __: FormData): Promise<ActionState> {
  void __;
  const u = await requireUser();
  if (!tracksAttendance(u)) return fail(NO_PUNCH);
  const today = cairoDate();
  const now = new Date();
  const db = await getDb();
  const open = await openPunch(u.id);
  if (open && open.workDate === today) {
    if (open.inPlace !== "home") return fail(IN_AT_OFFICE);
    if (now.getTime() - open.inAt.getTime() < 60_000) return fail("You just punched in. Punch out when you finish.");
    await db.update(schema.punches).set({ outAt: now, outPlace: "home", outLat: null, outLng: null }).where(eq(schema.punches.id, open.id));
    return done(await punchOutMessage(u.id, "Punched out from home. See you tomorrow.", u.name));
  }
  await db.insert(schema.punches).values({ userId: u.id, workDate: today, inAt: now, inPlace: "home", inLat: null, inLng: null });
  return done(await punchInMessage(u.id, u.name, { home: true }));
}

export async function punchOut(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const s = await getSettings();
  const open = await openPunch(u.id);
  if (!open || open.workDate !== cairoDate()) return fail("You're not punched in today.");
  if (open.inPlace === "home") return fail(IN_FROM_HOME);
  if (s.requireQr && open.inPlace === "qr" && !(await wfhApproved(u.id, cairoDate()))) return fail("Scan the QR code on the office screen to punch out.");
  const loc = readLocation(fd);
  const blocked = await locationBlock(u.id, cairoDate(), loc, s, "out");
  if (blocked) return fail(blocked);
  const db = await getDb();
  await db
    .update(schema.punches)
    .set({ outAt: new Date(), outPlace: await placeFor(loc.lat, loc.lng, loc.acc, s), outLat: loc.lat, outLng: loc.lng })
    .where(eq(schema.punches.id, open.id));
  return done(await punchOutMessage(u.id, "Punched out. See you tomorrow.", u.name));
}

// ---------------- leave / WFH requests ----------------
export async function submitRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const s = await getSettings();
  const type = str(fd, "type");
  // Either one range (start and end), or days picked one by one (dates, comma separated).
  const picked = [...new Set(str(fd, "dates").split(",").filter(Boolean))].sort();
  const start = picked[0] ?? str(fd, "start"), end = picked.at(-1) ?? str(fd, "end");
  const half = fd.get("half") === "on";
  const note = str(fd, "note").slice(0, 500);
  if (!(type in LEAVE_TYPES)) return fail("Pick what kind of request this is.");
  if (!picked.length && fd.has("dates")) return fail("Tap at least one day.");
  if (picked.length > MAX_PICKED) return fail(`Pick up to ${MAX_PICKED} days at a time.`);
  if (!picked.every(isRealDay) || !isISO(start) || !isISO(end)) return fail(picked.length ? "Pick valid days." : "Pick both dates.");
  if (end < start) return fail("The end date is before the start date.");
  if (toT(end) - toT(start) > 120 * DAY) return fail("That range is longer than 4 months. Split it into smaller requests.");
  if (toT(start) < toT(cairoDate()) - 60 * DAY) return fail("That's more than 60 days ago. Ask HR to log it for you.");
  if (type === "other" && !note) return fail("Add a note so your manager knows what this is.");
  const rules = rulesFor(s, u);
  const spans: Span[] = picked.length ? spansOf(picked, half) : [{ startDate: start, endDate: end, half: half && start === end }];
  const daysIn = (x: Span) => countWorkingDays(x.startDate, x.endDate, x.half, rules);
  const dayOff = spans.find((x) => daysIn(x) === 0);
  if (dayOff) return fail(spans.length > 1 ? `${fmtRange(dayOff.startDate, dayOff.endDate)} is a weekend, public holiday or your day off.` : "Those dates are all weekend, public holidays or your days off.");
  const doc = await readUpload(fd.get("document"), DOC_TYPES, DOC_MAX);
  if (doc && !doc.ok) return fail(doc.error);

  const db = await getDb();
  const overlap = await db
    .select({ startDate: schema.leaveRequests.startDate, endDate: schema.leaveRequests.endDate })
    .from(schema.leaveRequests)
    .where(
      and(
        eq(schema.leaveRequests.userId, u.id),
        inArray(schema.leaveRequests.status, ["pending_manager", "pending_ceo", "approved"]),
        lte(schema.leaveRequests.startDate, end),
        gte(schema.leaveRequests.endDate, start),
      ),
    );
  const taken = spans.find((x) => overlap.some((o) => o.startDate <= x.endDate && o.endDate >= x.startDate));
  if (taken) return fail(spans.length > 1 ? `You already have a request covering ${fmtRange(taken.startDate, taken.endDate)}.` : "You already have a request covering some of these dates.");
  if (type === "casual") {
    const others = await db
      .select({ startDate: schema.leaveRequests.startDate, endDate: schema.leaveRequests.endDate, half: schema.leaveRequests.half })
      .from(schema.leaveRequests)
      .where(and(
        eq(schema.leaveRequests.userId, u.id),
        eq(schema.leaveRequests.type, "casual"),
        inArray(schema.leaveRequests.status, ["pending_manager", "pending_ceo", "approved"]),
        lte(schema.leaveRequests.startDate, addDaysISO(end, 14)),
        gte(schema.leaveRequests.endDate, addDaysISO(start, -14)),
      ));
    if (spans.some((x) => casualRun(x, [...others, ...spans.filter((o) => o !== x)], rules) > CASUAL_IN_A_ROW)) return fail(CASUAL_ROW_ERROR);
  }

  const ceo = await getCeo();
  let status = "pending_ceo";
  let managerId: number | null = null;
  const now = new Date();
  const extra: Partial<typeof schema.leaveRequests.$inferInsert> = {};
  if (u.isCeo) {
    status = "approved";
    Object.assign(extra, { ceoId: u.id, ceoAction: "approved", ceoAt: now, ceoComment: "Own request" });
  } else if (u.managerId && u.managerId !== u.id && u.managerId !== ceo?.id) {
    status = "pending_manager";
    managerId = u.managerId;
  }
  // Separate days are separate requests, so each one can be approved, declined or cancelled on its own.
  const created = await db.insert(schema.leaveRequests).values(spans.map((x) => ({ userId: u.id, type, ...x, days: daysIn(x), note: note || null, status, managerId, ...extra }))).returning({ id: schema.leaveRequests.id });
  if (doc?.ok) for (const c of created) await db.insert(schema.requestDocuments).values({ requestId: c.id, userId: u.id, filename: doc.name, mime: doc.mime, size: doc.size, data: doc.data });
  const listed = spans.slice(0, 5).map((x) => fmtRange(x.startDate, x.endDate)).join(", ") + (spans.length > 5 ? ` and ${spans.length - 5} more` : "");
  const desc = `${LEAVE_TYPES[leaveTypeOf(type)].label.toLowerCase()} · ${listed}`;
  const sent = spans.length > 1 ? `sent ${spans.length} requests` : "sent a request";
  if (status === "pending_manager") await notify([managerId], { title: `${u.name} ${sent}`, body: desc, href: "/approvals", tone: "action" });
  if (status === "pending_ceo") await notify([ceo?.id], { title: `${u.name} ${sent}`, body: desc, href: "/approvals", tone: "action" });
  // FYI copy (e.g. a team lead who should know, but doesn't approve). Only type and dates, never the note.
  if (u.ccId && u.ccId !== u.id && u.ccId !== managerId && u.ccId !== ceo?.id) {
    const [approver] = managerId ? await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, managerId)).limit(1) : [];
    await notify([u.ccId], { title: `FYI: ${u.name} ${sent} to ${approver?.name ?? "the CEO"}`, body: desc, tone: "info" });
  }
  return done(status === "approved" ? "Logged and approved." : status === "pending_manager" ? "Sent to your manager." : "Sent to the CEO for approval.");
}

export async function cancelRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = num(fd, "id");
  if (!id) return fail("Missing request.");
  const db = await getDb();
  const res = await db
    .update(schema.leaveRequests)
    .set({ status: "cancelled", cancelledAt: new Date() })
    .where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.userId, u.id), inArray(schema.leaveRequests.status, ["pending_manager", "pending_ceo"])))
    .returning({ id: schema.leaveRequests.id });
  if (!res.length) return fail("This request can't be cancelled anymore.");
  return done("Request cancelled.");
}

export async function decideRequest(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = num(fd, "id");
  const action = str(fd, "action");
  const comment = str(fd, "comment").slice(0, 300) || null;
  if (!id || (action !== "approved" && action !== "rejected")) return fail("Pick approve or decline.");
  const db = await getDb();
  const [r] = await db.select().from(schema.leaveRequests).where(eq(schema.leaveRequests.id, id)).limit(1);
  if (!r) return fail("That request no longer exists.");
  if (r.userId === u.id && !u.isCeo) return fail("You can't approve your own request.");
  const now = new Date();

  if (r.status === "pending_manager") {
    if (u.isCeo) {
      // CEO acting directly: final decision.
      await db.update(schema.leaveRequests)
        .set({ status: action, ceoId: u.id, ceoAction: action, ceoComment: comment, ceoAt: now })
        .where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.status, "pending_manager")));
      await notify([r.userId], { title: action === "approved" ? "Your request is approved" : "Your request was declined", body: `${what(r)}${comment ? ` · “${comment}”` : ""}`, href: "/", tone: action === "approved" ? "good" : "bad" });
      return done(action === "approved" ? "Approved (final)." : "Declined.");
    }
    if (r.managerId !== u.id) return fail("Only this person's manager can decide this step.");
    await db.update(schema.leaveRequests)
      .set({ status: action === "approved" ? "pending_ceo" : "rejected", managerAction: action, managerComment: comment, managerAt: now })
      .where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.status, "pending_manager")));
    if (action === "approved") {
      const ceo = await getCeo();
      const [who] = await db.select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, r.userId)).limit(1);
      await notify([r.userId], { title: `${u.name} approved your request`, body: `${what(r)} · now with the CEO for final approval`, href: "/", tone: "info" });
      await notify([ceo?.id], { title: `${who?.name ?? "Someone"}'s request needs your final approval`, body: `${what(r)} · approved by ${u.name}`, href: "/approvals", tone: "action" });
    } else {
      await notify([r.userId], { title: `${u.name} declined your request`, body: `${what(r)}${comment ? ` · “${comment}”` : ""}`, href: "/", tone: "bad" });
    }
    return done(action === "approved" ? "Approved. Sent to the CEO for final approval." : "Declined.");
  }
  if (r.status === "pending_ceo") {
    if (!u.isCeo) return fail("Only the CEO gives final approval.");
    await db.update(schema.leaveRequests)
      .set({ status: action, ceoId: u.id, ceoAction: action, ceoComment: comment, ceoAt: now })
      .where(and(eq(schema.leaveRequests.id, id), eq(schema.leaveRequests.status, "pending_ceo")));
    await notify([r.userId], { title: action === "approved" ? "Your request is approved" : "Your request was declined", body: `${what(r)}${comment ? ` · “${comment}”` : ""}`, href: "/", tone: action === "approved" ? "good" : "bad" });
    return done(action === "approved" ? "Approved. It now counts in Leek wa el 3aleek." : "Declined.");
  }
  return fail("This request was already decided.");
}

// ---------------- people (admin) ----------------
async function requireAdmin() {
  const u = await requireUser();
  if (!u.isAdmin) redirect("/");
  return u;
}

export async function createPerson(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const name = str(fd, "name").slice(0, 80);
  const email = normalizeEmail(str(fd, "email"));
  const title = str(fd, "title").slice(0, 80) || null;
  const managerId = num(fd, "managerId");
  const ccId = num(fd, "ccId");
  const team = str(fd, "team").slice(0, 60) || null;
  const annual = num(fd, "annualDays");
  const startDate = str(fd, "startDate");
  if (startDate && (!isISO(startDate) || startDate > addDaysISO(cairoDate(), 366))) return fail("Pick a valid start date.");
  if (!name) return fail("Enter the person's name.");
  if (!validWorkEmail(email)) return fail(EMAIL_RULE);
  if (await emailTaken(email)) return fail(`${email} already has an account.`);
  const username = await freeUsername(usernameFromEmail(email));
  const db = await getDb();
  const pw = tempPassword();
  await db.insert(schema.users).values({
    name,
    username,
    email,
    title,
    team,
    startDate: startDate || null,
    birthday: isISO(str(fd, "birthday")) ? str(fd, "birthday") : null,
    managerId,
    ccId,
    passwordHash: await hashPassword(pw),
    isCeo: fd.get("isCeo") === "on",
    isHr: fd.get("isHr") === "on",
    isOwner: fd.get("isOwner") === "on",
    noAttendance: fd.get("noAttendance") === "on",
    isIntern: fd.get("isIntern") === "on",
    isAdmin: fd.get("isAdmin") === "on",
    annualDays: annual != null && annual >= 0 && annual <= 60 ? annual : null,
    mustChangePassword: true,
  });
  return done(`Account created for ${name}.`, { secret: `${email} / ${pw}` });
}

export async function updatePerson(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const id = num(fd, "id");
  if (!id) return fail("Missing person.");
  const managerId = num(fd, "managerId");
  if (managerId === id) return fail("Someone can't be their own manager.");
  const ccId = num(fd, "ccId");
  if (ccId === id) return fail("Pick someone else to keep informed.");
  const startDate = str(fd, "startDate");
  if (startDate && (!isISO(startDate) || startDate > addDaysISO(cairoDate(), 366))) return fail("Pick a valid start date.");
  const annual = num(fd, "annualDays");
  const email = normalizeEmail(str(fd, "email"));
  if (!validWorkEmail(email)) return fail(EMAIL_RULE);
  if (await emailTaken(email, id)) return fail(`${email} is already used by someone else.`);
  const isAdmin = fd.get("isAdmin") === "on";
  const active = fd.get("active") === "on";
  if (id === me.id && (!isAdmin || !active)) return fail("You can't remove your own admin access or deactivate yourself.");
  const db = await getDb();
  await db.update(schema.users).set({
    name: str(fd, "name").slice(0, 80) || undefined,
    title: str(fd, "title").slice(0, 80) || null,
    email,
    team: str(fd, "team").slice(0, 60) || null,
    extraTeams: parseTeams(str(fd, "extraTeams")).filter((t) => t !== str(fd, "team").trim()),
    startDate: startDate || null,
    birthday: isISO(str(fd, "birthday")) ? str(fd, "birthday") : null,
    managerId,
    ccId,
    isCeo: fd.get("isCeo") === "on",
    isHr: fd.get("isHr") === "on",
    isOwner: fd.get("isOwner") === "on",
    noAttendance: fd.get("noAttendance") === "on",
    isIntern: fd.get("isIntern") === "on",
    isAdmin,
    active,
    annualDays: annual != null && annual >= 0 && annual <= 60 ? annual : null,
    schedule: readSchedule(fd),
  }).where(eq(schema.users.id, id));
  if (!active) {
    await db.delete(schema.sessions).where(eq(schema.sessions.userId, id));
  }
  return done("Saved.");
}

/** The weekly schedule fields (plan-0 … plan-6). Normal office days aren't stored. */
function readSchedule(fd: FormData): WeekSchedule {
  const out: WeekSchedule = {};
  for (let d = 0; d < 7; d++) {
    const p = parsePlan(String(fd.get(`plan-${d}`) ?? ""));
    if (p && (p.mode !== "office" || p.half)) out[String(d)] = p;
  }
  return out;
}

/**
 * Admin: permanently delete someone's account and everything linked to it
 * (requests, punches, balances, notifications). Can't be undone, so it needs "DELETE" typed.
 */
export async function deletePerson(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireAdmin();
  const id = num(fd, "id");
  if (!id) return fail("Missing person.");
  if (str(fd, "confirm").toUpperCase() !== "DELETE") return fail("Type DELETE to confirm.");
  if (id === me.id) return fail("You can't delete your own account here. Use Delete my account in your menu.");
  const db = await getDb();
  const [p] = await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  if (!p) return fail("That person no longer exists.");
  if (p.isAdmin) {
    const admins = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.isAdmin, true), eq(schema.users.active, true)));
    if (admins.length <= 1) return fail("They're the only admin. Make someone else an admin first.");
  }
  await db.delete(schema.users).where(eq(schema.users.id, id));
  revalidatePath("/", "layout");
  redirect(`/people?deleted=${encodeURIComponent(p.name)}`);
}

export async function resetPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = num(fd, "id");
  if (!id) return fail("Missing person.");
  const db = await getDb();
  const [p] = await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1);
  if (!p) return fail("That person doesn't exist.");
  const pw = tempPassword();
  await db.update(schema.users).set({ passwordHash: await hashPassword(pw), mustChangePassword: true, failedLogins: 0, lockedUntil: null }).where(eq(schema.users.id, id));
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, id));
  return done(`New temporary password for ${p.name}.`, { secret: `${p.username} / ${pw}` });
}

// ---------------- settings (admin) ----------------
export async function saveSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const annualDays = num(fd, "annualDays"), casualCap = num(fd, "casualCap");
  if (annualDays == null || annualDays < 0 || annualDays > 60) return fail("Annual days must be between 0 and 60.");
  if (casualCap == null || casualCap < 0 || casualCap > 30) return fail("The casual cap must be between 0 and 30.");
  const weekend = fd.getAll("weekend").map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (weekend.length > 5) return fail("Leave at least two working days in the week.");
  const holidays: { date: string; name: string }[] = [];
  for (const line of str(fd, "holidays").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(\d{4}-\d{2}-\d{2})\s*(.*)$/);
    if (!m || Number.isNaN(toT(m[1]))) return fail(`Fix this holiday line: "${line.slice(0, 40)}". Start it with a date like 2026-12-25.`);
    holidays.push({ date: m[1], name: m[2].slice(0, 60) });
  }
  holidays.sort((a, b) => (a.date < b.date ? -1 : 1));
  const workStart = str(fd, "workStart");
  if (!/^\d{2}:\d{2}$/.test(workStart)) return fail("Set the work start time, like 10:00.");
  const graceMinutes = num(fd, "graceMinutes") ?? 15;
  const officeLat = num(fd, "officeLat"), officeLng = num(fd, "officeLng");
  if ((officeLat == null) !== (officeLng == null)) return fail("Fill in both office latitude and longitude, or leave both empty.");
  const officeRadiusM = Math.round(num(fd, "officeRadiusM") ?? 200);
  const requireQr = fd.get("requireQr") === "on";
  const enforceLocation = fd.get("enforceLocation") === "on";
  if (enforceLocation && (officeLat == null || officeLng == null)) return fail("Set the office location first, then turn on the range check.");
  const dayHours = num(fd, "dayHours") ?? 8;
  const firstYearDays = num(fd, "firstYearDays") ?? 15;
  if (firstYearDays < 0 || firstYearDays > 60) return fail("First-year days must be between 0 and 60.");
  if (dayHours < 1 || dayHours > 16) return fail("Hours in a normal day must be between 1 and 16.");
  const earlyLeaveMinutes = Math.round(num(fd, "earlyLeaveMinutes") ?? 120);
  if (earlyLeaveMinutes < 0 || earlyLeaveMinutes > 960) return fail("Early leave per month must be between 0 and 16 hours.");
  const db = await getDb();
  await getSettings();
  await db.update(schema.settings).set({
    annualDays, casualCap, weekend, holidays, workStart,
    graceMinutes: Math.max(0, Math.min(120, Math.round(graceMinutes))),
    officeLat, officeLng,
    officeRadiusM: Math.max(50, Math.min(5000, officeRadiusM)),
    requireQr,
    enforceLocation,
    dayHours,
    firstYearDays,
    earlyLeaveMinutes,
  }).where(eq(schema.settings.id, 1));
  return done("Settings saved.");
}

/** Turns one kind of notification on or off for everyone. */
export async function setCompanyAlert(kind: string, on: boolean): Promise<ActionState> {
  await requireAdmin();
  if (typeof kind !== "string" || !Object.hasOwn(COMPANY_ALERTS, kind)) return fail("That notification no longer exists.");
  await getSettings();
  const db = await getDb();
  const col = schema.settings.alertsOff;
  // One statement, so quick taps on several switches can't undo each other.
  await db.update(schema.settings).set({ alertsOff: on ? sql`array_remove(${col}, ${kind})` : sql`array_append(array_remove(${col}, ${kind}), ${kind})` }).where(eq(schema.settings.id, 1));
  const { label } = COMPANY_ALERTS[kind as keyof typeof COMPANY_ALERTS];
  return done(on ? `${label}: on for everyone.` : `${label}: off for everyone.`);
}

// HR / admin can close a punch someone forgot to close.
/** HR only: set a punch's arrival and leaving times, or add a punch on a day with none. */
export async function fixPunch(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!u.isHr) return fail("Only HR can fix punches.");
  const id = num(fd, "id");
  const inTime = str(fd, "inTime");
  const outTime = str(fd, "outTime");
  const hhmm = /^\d{2}:\d{2}$/;
  if ((inTime && !hhmm.test(inTime)) || (outTime && !hhmm.test(outTime))) return fail("Pick the times, like 9:30 AM.");
  const db = await getDb();
  if (id) {
    const [p] = await db.select().from(schema.punches).where(eq(schema.punches.id, id)).limit(1);
    if (!p) return fail("That punch no longer exists.");
    if (p.userId === u.id) return fail("Ask another HR person to fix your own punches.");
    const inAt = inTime ? cairoStamp(p.workDate, inTime) : p.inAt;
    const outAt = outTime ? cairoStamp(p.workDate, outTime) : p.outAt;
    if (outAt && outAt <= inAt) return fail("The leaving time must be after the arrival time.");
    const inChanged = inAt.getTime() !== p.inAt.getTime();
    const outChanged = (outAt?.getTime() ?? 0) !== (p.outAt?.getTime() ?? 0);
    if (!inChanged && !outChanged) return fail("Nothing changed.");
    await db.update(schema.punches).set({ inAt, outAt, ...(inChanged ? { inPlace: "fixed by HR" } : {}), ...(outChanged ? { outPlace: "fixed by HR" } : {}) }).where(eq(schema.punches.id, id));
    await notify([p.userId], { title: "HR fixed your punch", body: `${fmtRange(p.workDate, p.workDate)} · ${cairoTime(inAt)} → ${outAt ? cairoTime(outAt) : "?"}`, href: "/attendance", tone: "good" });
    return done("Punch fixed.");
  }
  const userId = num(fd, "userId");
  const workDate = str(fd, "workDate");
  if (!userId || !isISO(workDate)) return fail("Pick a day.");
  if (userId === u.id) return fail("Ask another HR person to fix your own punches.");
  if (!inTime) return fail("Pick the arrival time.");
  const inAt = cairoStamp(workDate, inTime);
  const outAt = outTime ? cairoStamp(workDate, outTime) : null;
  if (outAt && outAt <= inAt) return fail("The leaving time must be after the arrival time.");
  await db.insert(schema.punches).values({ userId, workDate, inAt, outAt, inPlace: "fixed by HR", outPlace: outAt ? "fixed by HR" : null });
  await notify([userId], { title: "HR added a punch for you", body: `${fmtRange(workDate, workDate)} · ${cairoTime(inAt)} → ${outAt ? cairoTime(outAt) : "?"}`, href: "/attendance", tone: "good" });
  return done("Punch added.");
}

// ---------------- punch fix requests ----------------
export async function requestPunchFix(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const workDate = str(fd, "workDate");
  const inTime = str(fd, "inTime") || null;
  const outTime = str(fd, "outTime") || null;
  const reason = str(fd, "reason").slice(0, 300);
  const punchId = num(fd, "punchId");
  const hhmm = /^\d{2}:\d{2}$/;
  if (!isISO(workDate) || workDate > cairoDate()) return fail("You can ask to fix today or past days only.");
  if (toT(workDate) < toT(cairoDate()) - 45 * DAY) return fail("That's more than 45 days ago. Talk to HR directly.");
  if (!inTime && !outTime) return fail("Enter the time you arrived, left, or both.");
  if ((inTime && !hhmm.test(inTime)) || (outTime && !hhmm.test(outTime))) return fail("Use times like 09:45.");
  if (inTime && outTime && outTime <= inTime) return fail("The leaving time must be after the arrival time.");
  if (!reason) return fail("Say briefly what happened, e.g. phone died.");
  const db = await getDb();
  if (punchId) {
    const [p] = await db.select().from(schema.punches).where(and(eq(schema.punches.id, punchId), eq(schema.punches.userId, u.id))).limit(1);
    if (!p) return fail("That punch isn't yours.");
  }
  const dup = await db.select({ id: schema.punchFixes.id }).from(schema.punchFixes)
    .where(and(eq(schema.punchFixes.userId, u.id), eq(schema.punchFixes.workDate, workDate), eq(schema.punchFixes.status, "pending"))).limit(1);
  if (dup.length) return fail("You already asked to fix this day. HR will get to it.");
  await db.insert(schema.punchFixes).values({ userId: u.id, workDate, punchId, inTime, outTime, reason });
  await notify(await hrIds(), { title: `${u.name} asked to fix a punch`, body: `${fmtRange(workDate, workDate)} · ${[inTime && `in ${inTime}`, outTime && `out ${outTime}`].filter(Boolean).join(", ")} · ${reason}`, href: "/attendance", tone: "action" });
  return done("Sent to HR.");
}

export async function decidePunchFix(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!u.isHr) return fail("Only HR can approve punch fixes.");
  const id = num(fd, "id");
  const action = str(fd, "action");
  const comment = str(fd, "comment").slice(0, 300) || null;
  if (!id || (action !== "approved" && action !== "rejected")) return fail("Pick approve or decline.");
  const db = await getDb();
  const [f] = await db.select().from(schema.punchFixes).where(and(eq(schema.punchFixes.id, id), eq(schema.punchFixes.status, "pending"))).limit(1);
  if (!f) return fail("This fix was already handled.");
  if (f.userId === u.id) return fail("Ask another HR person to approve your own fix.");
  if (action === "approved") {
    const inAt = f.inTime ? cairoStamp(f.workDate, f.inTime) : null;
    const outAt = f.outTime ? cairoStamp(f.workDate, f.outTime) : null;
    const target = f.punchId
      ? (await db.select().from(schema.punches).where(eq(schema.punches.id, f.punchId)).limit(1))[0]
      : undefined;
    // No specific punch: "arrived" fixes the day's first punch-in and "left" the day's last punch-out.
    const dayPunches = target ? [] : await db.select().from(schema.punches)
      .where(and(eq(schema.punches.userId, f.userId), eq(schema.punches.workDate, f.workDate))).orderBy(asc(schema.punches.inAt));
    if (target) {
      const nextIn = inAt ?? target.inAt;
      const nextOut = outAt ?? target.outAt;
      if (nextOut && nextOut <= nextIn) return fail("That would put the leaving time before the arrival time.");
      await db.update(schema.punches).set({ inAt: nextIn, outAt: nextOut, ...(inAt ? { inPlace: "fixed by HR" } : {}), ...(outAt ? { outPlace: "fixed by HR" } : {}) }).where(eq(schema.punches.id, target.id));
    } else if (dayPunches.length) {
      const first = dayPunches[0];
      const last = dayPunches[dayPunches.length - 1];
      if (inAt && inAt >= (first.outAt ?? new Date(8.64e15))) return fail("That arrival time is after the first punch-out of the day.");
      if (outAt && outAt <= (last === first && inAt ? inAt : last.inAt)) return fail("That would put the leaving time before the last arrival.");
      if (inAt) await db.update(schema.punches).set({ inAt, inPlace: "fixed by HR" }).where(eq(schema.punches.id, first.id));
      if (outAt) await db.update(schema.punches).set({ outAt, outPlace: "fixed by HR" }).where(eq(schema.punches.id, last.id));
    } else {
      if (!inAt) return fail("There's no punch that day, so an arrival time is needed.");
      await db.insert(schema.punches).values({ userId: f.userId, workDate: f.workDate, inAt, outAt, inPlace: "fixed by HR", outPlace: outAt ? "fixed by HR" : null });
    }
  }
  await db.update(schema.punchFixes).set({ status: action, decidedBy: u.id, decidedAt: new Date(), comment }).where(eq(schema.punchFixes.id, id));
  await notify([f.userId], {
    title: action === "approved" ? "Your punch fix is approved" : "Your punch fix was declined",
    body: `${fmtRange(f.workDate, f.workDate)}${comment ? ` · “${comment}”` : ""}`,
    href: "/attendance",
    tone: action === "approved" ? "good" : "bad",
  });
  return done(action === "approved" ? "Punch fixed." : "Declined.");
}

// ---------------- notifications ----------------
export async function markNotificationsRead() {
  const u = await requireUser();
  const db = await getDb();
  await db.update(schema.notifications).set({ readAt: new Date() }).where(and(eq(schema.notifications.userId, u.id), isNull(schema.notifications.readAt)));
  revalidatePath("/", "layout");
}

// ---------------- push notifications ----------------
export async function savePushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, device: string): Promise<ActionState> {
  const u = await requireUser();
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return fail("This browser gave an invalid subscription.");
  const db = await getDb();
  await db.insert(schema.pushSubscriptions)
    .values({ userId: u.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device.slice(0, 120) })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: u.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: device.slice(0, 120) } });
  await sendPush([u.id], { title: "Notifications are on", body: "You'll hear here when a request moves or needs you.", href: "/notifications", tag: "welcome" });
  return { ok: "Notifications are on for this device.", at: Date.now() };
}

/** Quietly re-registers a browser that already has notifications on (the server may have dropped it, or another person logged in on this device). */
export async function syncPushSubscription(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, device: string): Promise<void> {
  const u = await getCurrentUser();
  if (!u || !sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return;
  const db = await getDb();
  await db.insert(schema.pushSubscriptions)
    .values({ userId: u.id, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, device: String(device).slice(0, 120) })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: u.id, p256dh: sub.keys.p256dh, auth: sub.keys.auth } });
}

/** The phone app registers its token here: Firebase on Android (src/lib/fcm.ts), Apple on iPhone (src/lib/apns.ts). */
export async function saveNativePushToken(token: string, device: string, platform: "android" | "ios" = "android"): Promise<ActionState> {
  const u = await getCurrentUser();
  if (!u || u.mustChangePassword) return fail("Log in first.");
  if (typeof token !== "string" || !/^[\w:.-]{20,4096}$/.test(token)) return fail("This phone gave an invalid notification token.");
  const endpoint = (platform === "ios" ? APNS_PREFIX : FCM_PREFIX) + token;
  const db = await getDb();
  const existing = await db.select({ userId: schema.pushSubscriptions.userId }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, endpoint)).limit(1);
  await db.insert(schema.pushSubscriptions)
    .values({ userId: u.id, endpoint, p256dh: "", auth: "", device: String(device).slice(0, 120) })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: u.id, device: String(device).slice(0, 120) } });
  // Welcome only the first time this phone registers for this person (the app re-registers on every launch).
  if (existing[0]?.userId !== u.id) await sendPush([u.id], { title: "Notifications are on", body: "You'll hear here when a request moves or needs you.", href: "/notifications", tag: "welcome" });
  return { ok: "Notifications are on for this phone.", at: Date.now() };
}

export async function removePushSubscription(endpoint: string): Promise<ActionState> {
  const u = await requireUser();
  const db = await getDb();
  await db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.endpoint, endpoint), eq(schema.pushSubscriptions.userId, u.id)));
  return { ok: "Notifications are off for this device.", at: Date.now() };
}

// ---------------- self sign-up ----------------
export async function signUp(_: ActionState, fd: FormData): Promise<ActionState> {
  if (str(fd, "website")) return { ok: "Thanks!", at: Date.now() }; // bots fill the hidden field
  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 80);
  const email = normalizeEmail(str(fd, "email"));
  const title = str(fd, "title").slice(0, 80) || null;
  const password = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  if (name.length < 3 || !name.includes(" ")) return fail("Enter your full name (first and last).");
  if (!validWorkEmail(email)) return fail(EMAIL_RULE);
  const problem = passwordProblem(password);
  if (problem) return fail(problem);
  if (password !== confirm) return fail("The two passwords don't match.");
  const db = await getDb();
  if (await emailTaken(email)) return fail(`${email} already has an account. Log in, or ask an admin to reset your password.`);
  const username = await freeUsername(usernameFromEmail(email));
  const pending = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.approved, false)).limit(30);
  if (pending.length >= 25) return fail("Too many accounts are waiting for approval right now. Ask HR to add you.");
  await db.insert(schema.users).values({ name, username, email, title, passwordHash: await hashPassword(password), approved: false, mustChangePassword: false });
  const admins = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.isAdmin, true), eq(schema.users.active, true), eq(schema.users.approved, true)));
  await notify(admins.map((a) => a.id), { title: `${name} asked for an account`, body: `${email}${title ? ` · ${title}` : ""} · approve them on the People page`, href: "/people", tone: "action" });
  return { ok: "done", at: Date.now() };
}

export async function approveAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = num(fd, "id");
  if (!id) return fail("Missing person.");
  const managerId = num(fd, "managerId");
  const db = await getDb();
  const [p] = await db.select().from(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.approved, false))).limit(1);
  if (!p) return fail("That account was already handled.");
  await db.update(schema.users).set({
    approved: true,
    managerId,
    title: str(fd, "title").slice(0, 80) || p.title,
    isHr: fd.get("isHr") === "on",
  }).where(eq(schema.users.id, id));
  await notify([id], { title: "Welcome to Friendlies", body: "Your account is approved. Turn on notifications so you don't miss approvals.", href: "/notifications", tone: "good" });
  return done(`${p.name} can log in now.`);
}

export async function declineAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = num(fd, "id");
  if (!id) return fail("Missing person.");
  const db = await getDb();
  const res = await db.delete(schema.users).where(and(eq(schema.users.id, id), eq(schema.users.approved, false))).returning({ name: schema.users.name });
  if (!res.length) return fail("That account was already handled.");
  return done(`Declined ${res[0].name}'s account request.`);
}

export async function sendTestPush(): Promise<ActionState> {
  const u = await requireUser();
  const db = await getDb();
  const subs = await db.select({ id: schema.pushSubscriptions.id }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, u.id));
  if (!subs.length) return fail("No device has notifications turned on for your account yet.");
  await sendPush([u.id], { title: "Test notification", body: "Phone notifications are working.", href: "/notifications", tag: "test" });
  return { ok: `Sent to ${subs.length} device${subs.length === 1 ? "" : "s"}. It should arrive in a few seconds.`, at: Date.now() };
}

// ---------------- announcements ----------------
/** HR, the CEO and admins post company news; everyone reads it. */
const canAnnounce = (u: { isAdmin: boolean; isCeo: boolean; isHr: boolean }) => u.isAdmin || u.isCeo || u.isHr;

export async function postAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!canAnnounce(u)) return fail("Only HR, the CEO and admins can post announcements.");
  const title = str(fd, "title").slice(0, 120);
  const body = str(fd, "body").slice(0, 4000);
  if (!title) return fail("Add a title.");
  if (!body) return fail("Write the announcement.");
  const pinned = fd.get("pinned") === "on";
  const db = await getDb();
  await db.insert(schema.announcements).values({ authorId: u.id, title, body, pinned });
  if (fd.get("notify") === "on") {
    const everyone = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.active, true), eq(schema.users.approved, true)));
    await notify(everyone.map((x) => x.id).filter((id) => id !== u.id), { title: `📣 ${title}`, body: body.slice(0, 140), href: "/announcements", tone: "info" });
  }
  return done(fd.get("notify") === "on" ? "Posted and everyone was notified." : "Posted.");
}

export async function toggleAnnouncementPin(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!canAnnounce(u)) return fail("Not allowed.");
  const id = num(fd, "id");
  if (!id) return fail("Missing announcement.");
  const db = await getDb();
  const [a] = await db.select({ pinned: schema.announcements.pinned }).from(schema.announcements).where(eq(schema.announcements.id, id)).limit(1);
  if (!a) return fail("That announcement no longer exists.");
  await db.update(schema.announcements).set({ pinned: !a.pinned }).where(eq(schema.announcements.id, id));
  return done(a.pinned ? "Unpinned." : "Pinned to the top.");
}

export async function deleteAnnouncement(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  if (!canAnnounce(u)) return fail("Not allowed.");
  const id = num(fd, "id");
  if (!id) return fail("Missing announcement.");
  const db = await getDb();
  await db.delete(schema.announcements).where(eq(schema.announcements.id, id));
  return done("Announcement deleted.");
}

// ---------------- profile photo ----------------
/** Save the signed-in person's profile photo (the browser crops and shrinks it first). */
export async function saveAvatar(fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const f = await readUpload(fd.get("photo"), PHOTO_TYPES, PHOTO_MAX);
  if (!f) return fail("Pick a photo first.");
  if (!f.ok) return fail(f.error);
  const db = await getDb();
  await db.insert(schema.userAvatars).values({ userId: u.id, mime: f.mime, data: f.data, updatedAt: new Date() })
    .onConflictDoUpdate({ target: schema.userAvatars.userId, set: { mime: f.mime, data: f.data, updatedAt: new Date() } });
  await db.update(schema.users).set({ avatarVersion: (u.avatarVersion || 0) + 1 }).where(eq(schema.users.id, u.id));
  return done("Photo updated.");
}
export async function removeAvatar(): Promise<ActionState> {
  const u = await requireUser();
  const db = await getDb();
  await db.delete(schema.userAvatars).where(eq(schema.userAvatars.userId, u.id));
  await db.update(schema.users).set({ avatarVersion: 0 }).where(eq(schema.users.id, u.id));
  return done("Photo removed.");
}

// ---------------- request documents (e.g. sick notes) ----------------
/** Attach or replace the document on one of your own requests. */
export async function attachRequestDocument(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = num(fd, "id");
  if (!id) return fail("Missing request.");
  const db = await getDb();
  const [r] = await db.select({ userId: schema.leaveRequests.userId, status: schema.leaveRequests.status }).from(schema.leaveRequests).where(eq(schema.leaveRequests.id, id)).limit(1);
  if (!r || r.userId !== u.id) return fail("You can only add documents to your own requests.");
  if (r.status === "cancelled") return fail("This request was cancelled.");
  const f = await readUpload(fd.get("document"), DOC_TYPES, DOC_MAX);
  if (!f) return fail("Pick a file first.");
  if (!f.ok) return fail(f.error);
  await db.insert(schema.requestDocuments).values({ requestId: id, userId: u.id, filename: f.name, mime: f.mime, size: f.size, data: f.data })
    .onConflictDoUpdate({ target: schema.requestDocuments.requestId, set: { filename: f.name, mime: f.mime, size: f.size, data: f.data, createdAt: new Date() } });
  return done("Document attached. Only you, HR, the CEO and admins can open it.");
}
export async function removeRequestDocument(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser();
  const id = num(fd, "id");
  if (!id) return fail("Missing request.");
  const db = await getDb();
  await db.delete(schema.requestDocuments).where(and(eq(schema.requestDocuments.requestId, id), eq(schema.requestDocuments.userId, u.id)));
  return done("Document removed.");
}

// ---------------- personal calendar link ----------------
/** The person's private calendar link secret; created the first time they ask for it. */
export async function getCalendarToken(): Promise<{ token?: string; error?: string }> {
  const u = await requireUser();
  if (u.calendarToken) return { token: u.calendarToken };
  const token = randomBytes(24).toString("base64url");
  const db = await getDb();
  await db.update(schema.users).set({ calendarToken: token }).where(eq(schema.users.id, u.id));
  return { token };
}

/** Makes a new secret, so the old link stops working (use it if a link was shared by mistake). */
export async function resetCalendarToken(): Promise<{ token?: string; error?: string }> {
  const u = await requireUser();
  const token = randomBytes(24).toString("base64url");
  const db = await getDb();
  await db.update(schema.users).set({ calendarToken: token }).where(eq(schema.users.id, u.id));
  revalidatePath("/calendar");
  return { token };
}

// ---------------- QR punch ----------------
/** Punch in (or out, if already in) by scanning the rotating office QR code. */
/** Punch in, or out if already in today, recorded as an office QR punch. */
async function togglePunchQr(userId: number, loc: { lat: number | null; lng: number | null }): Promise<ActionState & { mode?: "in" | "out"; time?: string }> {
  const db = await getDb();
  const today = cairoDate();
  const now = new Date();
  const open = await openPunch(userId);
  if (open && open.workDate === today) {
    if (open.inPlace === "home") return { error: IN_FROM_HOME, at: Date.now() };
    if (now.getTime() - open.inAt.getTime() < 60_000) return { ok: "You just punched in. Scan again when you leave.", mode: "in", time: cairoTime(open.inAt), at: Date.now() };
    await db.update(schema.punches).set({ outAt: now, outPlace: "qr", outLat: loc.lat, outLng: loc.lng }).where(eq(schema.punches.id, open.id));
    revalidatePath("/", "layout");
    return { ok: await punchOutMessage(userId, "Punched out. See you tomorrow."), mode: "out", time: cairoTime(now), at: Date.now() };
  }
  await db.insert(schema.punches).values({ userId, workDate: today, inAt: now, inPlace: "qr", inLat: loc.lat, inLng: loc.lng });
  revalidatePath("/", "layout");
  return { ok: await punchInMessage(userId, null), mode: "in", time: cairoTime(now), at: Date.now() };
}

/** Scanning the rotating QR on the office screen. */
type ScanLoc = { lat: number; lng: number; acc: number } | null | undefined;
const cleanLoc = (l: ScanLoc) =>
  l && Number.isFinite(l.lat) && Number.isFinite(l.lng) && Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180
    ? { lat: l.lat, lng: l.lng, acc: Number.isFinite(l.acc) ? l.acc : null }
    : { lat: null, lng: null, acc: null };

export async function punchByQr(token: string, where?: ScanLoc): Promise<ActionState & { mode?: "in" | "out"; time?: string }> {
  const u = await requireUser();
  if (!tracksAttendance(u)) return { error: NO_PUNCH, at: Date.now() };
  const s = await getSettings();
  if (!s.kioskSecret || !token || !verifyQrToken(s.kioskSecret, token)) {
    return { error: "This QR code has expired. Scan the code on the office screen again.", at: Date.now() };
  }
  const loc = cleanLoc(where);
  const blocked = await locationBlock(u.id, cairoDate(), loc, s, (await openPunch(u.id))?.workDate === cairoDate() ? "out" : "in");
  if (blocked) return { error: blocked, at: Date.now() };
  return togglePunchQr(u.id, loc);
}

/** Scanning the fixed, printed QR poster in the office. */
export async function punchByFixedQr(code: string, where?: ScanLoc): Promise<ActionState & { mode?: "in" | "out"; time?: string }> {
  const u = await requireUser();
  if (!tracksAttendance(u)) return { error: NO_PUNCH, at: Date.now() };
  const s = await getSettings();
  if (!s.fixedQrCode || !code || code !== s.fixedQrCode) {
    return { error: "This QR poster is no longer valid. Ask an admin for the new one.", at: Date.now() };
  }
  const loc = cleanLoc(where);
  const blocked = await locationBlock(u.id, cairoDate(), loc, s, (await openPunch(u.id))?.workDate === cairoDate() ? "out" : "in");
  if (blocked) return { error: blocked, at: Date.now() };
  return togglePunchQr(u.id, loc);
}

/** Admin: create or replace the printed QR poster. Replacing makes old printouts stop working. */
export async function resetFixedQr(): Promise<ActionState> {
  await requireAdmin();
  await getSettings();
  const db = await getDb();
  await db.update(schema.settings).set({ fixedQrCode: newKioskKey() }).where(eq(schema.settings.id, 1));
  return done("New QR poster created. Print it and replace the old one.");
}

/** Admin: save the network this device is on right now as an office network. */
export async function addOfficeNetwork(): Promise<ActionState> {
  await requireAdmin();
  const ip = await clientIp();
  if (!ip) return fail("Couldn't read this network's address. Try again from the live site.");
  const s = await getSettings();
  if (s.officeIps.includes(ip)) return done(`This network (${ip}) is already saved.`);
  const db = await getDb();
  await db.update(schema.settings).set({ officeIps: [...s.officeIps, ip].slice(-10) }).where(eq(schema.settings.id, 1));
  return done(`Saved ${ip} as an office network.`);
}

export async function removeOfficeNetwork(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const ip = str(fd, "ip");
  const s = await getSettings();
  const db = await getDb();
  await db.update(schema.settings).set({ officeIps: s.officeIps.filter((x) => x !== ip) }).where(eq(schema.settings.id, 1));
  return done(`Removed ${ip}.`);
}

/** Admin: create (or replace) the link that opens the office QR screen. Replacing invalidates the old screen. */
export async function resetKiosk(): Promise<ActionState> {
  await requireAdmin();
  await getSettings();
  const db = await getDb();
  await db.update(schema.settings).set({ kioskKey: newKioskKey(), kioskSecret: newKioskSecret() }).where(eq(schema.settings.id, 1));
  return done("New QR screen link created. Open it on the office screen.");
}

// ---------------- personal look & layout ----------------
export async function savePrefs(prefs: unknown): Promise<ActionState> {
  const u = await requireUser();
  const { normalizePrefs } = await import("@/lib/prefs");
  const db = await getDb();
  await db.update(schema.users).set({ prefs: normalizePrefs(prefs) as unknown as Record<string, unknown> }).where(eq(schema.users.id, u.id));
  return { ok: "Saved", at: Date.now() };
}

// ---------------- break room: office hunt ----------------
const huntCode = () => randomBytesHex(12);
function randomBytesHex(n: number) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Buffer.from(a).toString("base64url");
}
async function requireHuntAdmin() {
  const u = await requireUser();
  if (!u.isAdmin && !u.isHr) redirect("/break");
  return u;
}

export async function createHuntItem(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireHuntAdmin();
  const name = str(fd, "name").slice(0, 60);
  const clue = str(fd, "clue").slice(0, 200);
  const points = Math.max(1, Math.min(100, Math.round(num(fd, "points") ?? 10)));
  if (!name) return fail("Name the thing you're hiding, e.g. 'Gold mug'.");
  if (!clue) return fail("Write a clue, e.g. 'Where the coffee smells strongest'.");
  const db = await getDb();
  await db.insert(schema.huntItems).values({ name, clue, points, code: huntCode() });
  const everyone = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.active, true), eq(schema.users.approved, true)));
  if (await alertOn("hunt")) await notify(everyone.map((x) => x.id), { title: "New office hunt clue 🔎", body: clue, href: "/break", tone: "action" });
  return done("Added. Print its QR sticker and hide it.");
}

/** Moved the item somewhere new: new sticker code, everyone can find it again. */
export async function newHuntRound(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireHuntAdmin();
  const id = num(fd, "id");
  const clue = str(fd, "clue").slice(0, 200);
  if (!id) return fail("Missing item.");
  const db = await getDb();
  const [it] = await db.select().from(schema.huntItems).where(eq(schema.huntItems.id, id)).limit(1);
  if (!it) return fail("That item no longer exists.");
  await db.update(schema.huntItems).set({ round: it.round + 1, code: huntCode(), active: true, ...(clue ? { clue } : {}) }).where(eq(schema.huntItems.id, id));
  const everyone = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.active, true), eq(schema.users.approved, true)));
  if (await alertOn("hunt")) await notify(everyone.map((x) => x.id), { title: `${it.name} is hidden again 🔎`, body: clue || it.clue, href: "/break", tone: "action" });
  return done("New round started. Print the new sticker: the old one no longer works.");
}

export async function toggleHuntItem(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireHuntAdmin();
  const id = num(fd, "id");
  if (!id) return fail("Missing item.");
  const db = await getDb();
  const [it] = await db.select().from(schema.huntItems).where(eq(schema.huntItems.id, id)).limit(1);
  if (!it) return fail("That item no longer exists.");
  await db.update(schema.huntItems).set({ active: !it.active }).where(eq(schema.huntItems.id, id));
  return done(it.active ? "Hidden from the hunt." : "Back in the hunt.");
}

/** Scanning a hidden sticker. */
export async function claimHunt(code: string): Promise<ActionState & { name?: string; points?: number; first?: boolean }> {
  const u = await requireUser();
  const db = await getDb();
  const [it] = await db.select().from(schema.huntItems).where(and(eq(schema.huntItems.code, code), eq(schema.huntItems.active, true))).limit(1);
  if (!it) return { error: "This sticker isn't part of the hunt anymore. Check the Break room for current clues.", at: Date.now() };
  const already = await db.select({ id: schema.huntFinds.id }).from(schema.huntFinds)
    .where(and(eq(schema.huntFinds.itemId, it.id), eq(schema.huntFinds.round, it.round), eq(schema.huntFinds.userId, u.id))).limit(1);
  if (already.length) return { ok: "You already found this one. Go find the next!", name: it.name, points: 0, at: Date.now() };
  const others = await db.select({ id: schema.huntFinds.id }).from(schema.huntFinds)
    .where(and(eq(schema.huntFinds.itemId, it.id), eq(schema.huntFinds.round, it.round))).limit(1);
  const first = others.length === 0;
  const points = it.points + (first ? 5 : 0);
  await db.insert(schema.huntFinds).values({ userId: u.id, itemId: it.id, round: it.round, points }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: first ? "First to find it! +5 bonus." : "Found it!", name: it.name, points, first, at: Date.now() };
}

// ---------------- break room: games ----------------
export async function saveGameScore(game: string, metrics: Record<string, number>): Promise<ActionState & { points?: number; score?: number; best?: boolean; doubled?: boolean; label?: string }> {
  const u = await requireUser();
  const { isGame, scoreGame, dailyPick, SCORING_GAMES_PER_DAY } = await import("@/lib/games");
  if (!isGame(game)) return { error: "Unknown game.", at: Date.now() };
  const result = scoreGame(game, metrics ?? {});
  if (!result) return { error: "That score doesn't look right.", at: Date.now() };
  const { gamesToday } = await import("@/lib/fun");
  const today = cairoDate();
  const played = (await gamesToday(u.id)).filter((g) => g.points > 0).length;
  const doubled = dailyPick(today) === game;
  const points = played >= SCORING_GAMES_PER_DAY ? 0 : result.points * (doubled ? 2 : 1);
  const db = await getDb();
  const prev = await db.select({ score: schema.gameScores.score }).from(schema.gameScores)
    .where(and(eq(schema.gameScores.userId, u.id), eq(schema.gameScores.game, game)));
  const best = prev.length > 0 && prev.every((p) => result.score > p.score);
  await db.insert(schema.gameScores).values({ userId: u.id, game, score: result.score, points, playedOn: today });
  revalidatePath("/break");
  return {
    ok: points ? `+${points} points${doubled ? " (today's pick, double!)" : ""}` : `Nice! Points max out after ${SCORING_GAMES_PER_DAY} games a day.`,
    points, score: result.score, best, doubled, label: result.label, at: Date.now(),
  };
}

// ---------------- delete my account (store requirement) ----------------
export async function deleteMyAccount(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requireUser({ allowMustChange: true });
  const password = String(fd.get("password") ?? "");
  if (str(fd, "confirm").toUpperCase() !== "DELETE") return fail('Type DELETE to confirm.');
  if (!(await checkPassword(password, u.passwordHash))) return fail("Your password is wrong.");
  const db = await getDb();
  if (u.isAdmin) {
    const admins = await db.select({ id: schema.users.id }).from(schema.users).where(and(eq(schema.users.isAdmin, true), eq(schema.users.active, true)));
    if (admins.length <= 1) return fail("You're the only admin. Make someone else an admin on the People page first.");
  }
  await db.delete(schema.users).where(eq(schema.users.id, u.id));
  await destroySession();
  return { ok: "Your account has been deleted.", at: Date.now(), go: "/login" };
}

// ---------------- teams ----------------
async function requireTeamEditor() {
  const u = await requireUser();
  if (!seesEveryone(u)) redirect("/");
  return u;
}
const cleanTeam = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 60);

/**
 * Team membership. mode "move" (default): make this their main team (empty = no team at all).
 * mode "add": also put them in this team, keeping their other teams.
 * mode "remove": take them out of the team named in "from" only.
 */
export async function setPersonTeam(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireTeamEditor();
  const id = num(fd, "userId");
  if (!id) return fail("Pick a person.");
  const mode = str(fd, "mode") || "move";
  const team = cleanTeam(str(fd, "team"));
  const db = await getDb();
  const [cur] = await db.select({ name: schema.users.name, team: schema.users.team, extraTeams: schema.users.extraTeams }).from(schema.users).where(eq(schema.users.id, id)).limit(1);
  if (!cur) return fail("That person doesn't exist any more.");
  const extras = cur.extraTeams ?? [];
  let main: string | null = cur.team;
  let others: string[] = extras;
  let msg: string;
  if (mode === "add") {
    if (!team) return fail("Type a team name.");
    if (teamsOf(cur).includes(team)) return { ok: `${cur.name} is already in ${team}.`, at: Date.now() };
    if (!main) main = team; else others = [...extras, team];
    msg = `${cur.name} is now also in ${team}.`;
  } else if (mode === "remove") {
    const from = str(fd, "from");
    if (main === from) { main = extras[0] ?? null; others = extras.slice(1); }
    else others = extras.filter((t) => t !== from);
    msg = `${cur.name} was taken out of ${from}.`;
  } else {
    main = team || null;
    others = team ? extras.filter((t) => t !== team) : [];
    msg = team ? `${cur.name}'s main team is now ${team}.` : `${cur.name} was taken out of every team.`;
  }
  await db.update(schema.users).set({ team: main, extraTeams: others }).where(eq(schema.users.id, id));
  revalidatePath("/", "layout");
  return { ok: msg, at: Date.now() };
}

export async function renameTeam(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireTeamEditor();
  const from = str(fd, "from");
  const to = cleanTeam(str(fd, "to"));
  if (!from || !to) return fail("Type a team name.");
  if (from === to) return { ok: "Nothing changed.", at: Date.now() };
  const db = await getDb();
  await db.update(schema.users).set({ team: to }).where(eq(schema.users.team, from));
  await db.update(schema.users).set({ extraTeams: sql`array_replace(${schema.users.extraTeams}, ${from}, ${to})` }).where(sql`${from} = any(${schema.users.extraTeams})`);
  revalidatePath("/", "layout");
  return { ok: `Renamed to ${to}.`, at: Date.now() };
}
