import { cache } from "react";
import { and, asc, desc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { LeaveRequest, Punch, Settings, User } from "@/db/schema";
import { addDays, cairoDate, cairoMinutes, countWorkingDays, isWorkingDay, periodBounds } from "./time";
import { planFor, rulesFor, startShift } from "./schedule";
import { leaveTypeOf } from "./leave";

export const getSettings = cache(async (): Promise<Settings> => {
  const db = await getDb();
  const rows = await db.select().from(schema.settings).where(eq(schema.settings.id, 1)).limit(1);
  if (rows[0]) return rows[0];
  const inserted = await db.insert(schema.settings).values({ id: 1 }).onConflictDoNothing().returning();
  if (inserted[0]) return inserted[0];
  const again = await db.select().from(schema.settings).where(eq(schema.settings.id, 1)).limit(1);
  return again[0];
});

export const activeUsers = cache(async (): Promise<User[]> => {
  const db = await getDb();
  return db.select().from(schema.users).where(and(eq(schema.users.active, true), eq(schema.users.approved, true))).orderBy(asc(schema.users.name));
});
export const allUsers = cache(async (): Promise<User[]> => {
  const db = await getDb();
  return db.select().from(schema.users).where(eq(schema.users.approved, true)).orderBy(desc(schema.users.active), asc(schema.users.name));
});
export async function pendingUsers(): Promise<User[]> {
  const db = await getDb();
  return db.select().from(schema.users).where(eq(schema.users.approved, false)).orderBy(asc(schema.users.createdAt));
}
export async function usersById(): Promise<Map<number, User>> {
  return new Map((await allUsers()).map((u) => [u.id, u]));
}
export async function getCeo(): Promise<User | null> {
  const db = await getDb();
  const rows = await db.select().from(schema.users).where(and(eq(schema.users.isCeo, true), eq(schema.users.active, true))).limit(1);
  return rows[0] ?? null;
}
export const directReportIds = cache(async (managerId: number) => {
  const db = await getDb();
  const rows = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.managerId, managerId));
  return rows.map((r) => r.id);
});

export async function requestsFor(userId: number): Promise<LeaveRequest[]> {
  const db = await getDb();
  return db.select().from(schema.leaveRequests).where(eq(schema.leaveRequests.userId, userId)).orderBy(desc(schema.leaveRequests.startDate));
}

/** Requests overlapping [from, to], optionally limited to some statuses. */
export async function requestsInRange(from: string, to: string, statuses?: string[]): Promise<LeaveRequest[]> {
  const db = await getDb();
  const conds = [lte(schema.leaveRequests.startDate, to), gte(schema.leaveRequests.endDate, from)];
  if (statuses) conds.push(inArray(schema.leaveRequests.status, statuses));
  return db.select().from(schema.leaveRequests).where(and(...conds)).orderBy(asc(schema.leaveRequests.startDate));
}

export async function approvalQueue(u: User) {
  const db = await getDb();
  const conds = [and(eq(schema.leaveRequests.status, "pending_manager"), eq(schema.leaveRequests.managerId, u.id))];
  if (u.isCeo) {
    conds.push(eq(schema.leaveRequests.status, "pending_ceo"));
    conds.push(eq(schema.leaveRequests.status, "pending_manager"));
  }
  return db.select().from(schema.leaveRequests).where(or(...conds)).orderBy(asc(schema.leaveRequests.createdAt));
}
export async function approvalCount(u: User) {
  const leave = (await approvalQueue(u)).filter((r) => r.status === "pending_ceo" ? u.isCeo : r.managerId === u.id).length;
  if (!u.isCeo) return leave;
  const db = await getDb();
  const early = await db.select({ id: schema.earlyLeaves.id }).from(schema.earlyLeaves).where(eq(schema.earlyLeaves.status, "pending"));
  return leave + early.length;
}

export type Usage = Record<"annual" | "casual" | "sick" | "wfh" | "unpaid" | "other", number> & { pending: number; pendingAnnual: number };

export function usageFor(reqs: LeaveRequest[], rules: Settings, year: string): Usage {
  const u: Usage = { annual: 0, casual: 0, sick: 0, wfh: 0, unpaid: 0, other: 0, pending: 0, pendingAnnual: 0 };
  const from = `${year}-01-01`, to = `${year}-12-31`;
  for (const r of reqs) {
    const d = countWorkingDays(r.startDate, r.endDate, r.half, rules, from, to);
    if (r.status === "approved") u[leaveTypeOf(r.type)] += d;
    else if (r.status === "pending_manager" || r.status === "pending_ceo") {
      u.pending++;
      if (r.type === "annual" || r.type === "casual") u.pendingAnnual += d;
    }
  }
  return u;
}
export const allowanceOf = (u: User, s: Settings) => (typeof u.annualDays === "number" ? u.annualDays : s.annualDays);

// ---- yearly allowance with carry-over ----
/** The first year the app tracked leave. Unused days carry forward from here, year after year. */
export const CARRY_FROM_YEAR = 2026;
/** Per year: a correction ("delta", added) or a fixed opening balance ("opening", that year's whole total). */
export type Adjustment = { days: number; kind: "delta" | "opening" };
export type Adjustments = Map<number, Adjustment>;

export async function adjustmentsFor(userId: number): Promise<Adjustments> {
  const db = await getDb();
  const rows = await db.select().from(schema.leaveAdjustments).where(eq(schema.leaveAdjustments.userId, userId));
  return new Map(rows.map((r) => [r.year, { days: r.days, kind: r.kind === "opening" ? "opening" : "delta" } as Adjustment]));
}
export async function allAdjustments(): Promise<Map<number, Adjustments>> {
  const db = await getDb();
  const out = new Map<number, Adjustments>();
  for (const r of await db.select().from(schema.leaveAdjustments)) {
    if (!out.has(r.userId)) out.set(r.userId, new Map());
    out.get(r.userId)!.set(r.year, { days: r.days, kind: r.kind === "opening" ? "opening" : "delta" });
  }
  return out;
}

/** Carried-over days can only be used until this day of the new year (MM-DD); what's left then expires. */
export const CARRY_DEADLINE = "03-31";

const halfDays = (n: number) => Math.round(n * 2) / 2;

/** The day an intern earns annual leave: 6 months after starting (Egypt Labour Law 14/2025), or null without a start date. */
export function internLeaveFrom(u: Pick<User, "startDate">): string | null {
  if (!u.startDate) return null;
  const y = Number(u.startDate.slice(0, 4)), m = Number(u.startDate.slice(5, 7)) + 6;
  const yy = y + Math.floor((m - 1) / 12), mm = ((m - 1) % 12) + 1;
  const last = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const dd = Math.min(Number(u.startDate.slice(8, 10)), last);
  return `${yy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** Annual days a year after 10 full years of service (Egypt Labour Law 14/2025). */
export const SENIOR_DAYS = 30;
const anniversary = (start: string, years: number) => `${Number(start.slice(0, 4)) + years}${start.slice(4)}`;

/** Annual days earned from the start date to the end of `year`, month by month (started by the 15th = that month counts). */
function earnedBy(start: string, s: Settings, year: number, asOf: string): number {
  const first = Number(start.slice(0, 4)) * 12 + Number(start.slice(5, 7)) - 1 + (Number(start.slice(8, 10)) <= 15 ? 0 : 1);
  const months = Math.max(0, (year + 1) * 12 - first);
  let days = (Math.min(months, 12) * s.firstYearDays) / 12;
  if (asOf >= anniversary(start, 1)) days += (Math.max(0, months - 12) * s.annualDays) / 12;
  if (asOf >= anniversary(start, 10)) days += (Math.max(0, months - 120) * Math.max(0, SENIOR_DAYS - s.annualDays)) / 12;
  return halfDays(days);
}

/**
 * Yearly annual days for one person, before carry-over:
 * - an explicit "Yearly annual days" on their profile always wins;
 * - no start date: the company default (Settings → annual days);
 * - otherwise by service month: the first 12 months earn the first-year days, later months the full days, and
 *   30 a year after 10 years. Each new rate opens on the work anniversary.
 * Example (15 then 21), started 1 Jul 2026: 7.5 for Jul–Dec 2026, 7.5 for Jan–Jun 2027, then 10.5 more for Jul–Dec 2027.
 */
export function yearlyDays(u: User, s: Settings, year: number, asOf: string): number {
  if (typeof u.annualDays === "number") return u.annualDays;
  // Interns: no annual leave until 6 months of service (and none without a start date to count from).
  const internFrom = u.isIntern ? internLeaveFrom(u) : null;
  if (u.isIntern && (!internFrom || asOf < internFrom)) return 0;
  if (!u.startDate) return s.annualDays;
  // An intern's first months are credited in the year they open, so they can't expire before they could be used.
  const opens = Number((internFrom ?? u.startDate).slice(0, 4));
  if (year < opens) return 0;
  return earnedBy(u.startDate, s, year, asOf) - (year === opens ? 0 : earnedBy(u.startDate, s, year - 1, asOf));
}

/** The next days to open later this year: on a work anniversary (e.g. 10.5 more from 1 July) or an intern's 6 months. */
export function opensLater(u: User, s: Settings, adj: Adjustments | undefined, today: string): { date: string; days: number } | null {
  const year = Number(today.slice(0, 4));
  if (!u.startDate || adj?.get(year)?.kind === "opening") return null;
  const now = yearlyDays(u, s, year, today);
  const dates = [u.isIntern ? internLeaveFrom(u) : null, `${year}${u.startDate.slice(4)}`]
    .filter((d): d is string => !!d && d > today && d.startsWith(`${year}-`)).sort();
  for (const date of dates) {
    const days = yearlyDays(u, s, year, date) - now;
    if (days > 0) return { date, days };
  }
  return null;
}

/** When someone moves to the full yearly days (their 1-year anniversary), or null if unknown. */
export const fullDaysFrom = (u: User) => (u.startDate ? `${Number(u.startDate.slice(0, 4)) + 1}${u.startDate.slice(4)}` : null);

/** Approved annual + casual working days between two dates (inclusive). */
function usedBetween(reqs: LeaveRequest[], rules: Settings, from: string, to: string) {
  let n = 0;
  for (const r of reqs) if (r.status === "approved" && (r.type === "annual" || r.type === "casual")) n += countWorkingDays(r.startDate, r.endDate, r.half, rules, from, to);
  return n;
}

export type Balance = {
  year: number;
  /** this year's own days (tenure rules, or the opening balance) */
  yearly: number;
  /** days brought in from last year: unused (positive) or overdrawn (negative) */
  carried: number;
  /** carried days that lapsed because they weren't used by the deadline */
  expired: number;
  /** last day the carried days can be used, when there are any */
  carryDeadline: string | null;
  /** carried days still usable before the deadline */
  carriedLeft: number;
  /** this year's total so far: yearly + carried − expired */
  allowance: number;
  /** approved annual + casual days this year */
  used: number;
  left: number;
};

/**
 * Annual balance for a year. Each year's unused days roll into the next but must be used by 31 March
 * (days taken in January–March use the carried days first); overdrawn days carry as a deduction and never lapse.
 */
export function balanceFor(u: User, reqs: LeaveRequest[], rules: Settings, adj: Adjustments | undefined, year: number, asOf: string = cairoDate()): Balance {
  let carriedIn = 0;
  let last: Balance = { year, yearly: 0, carried: 0, expired: 0, carryDeadline: null, carriedLeft: 0, allowance: 0, used: 0, left: 0 };
  for (let y = Math.min(CARRY_FROM_YEAR, year); y <= year; y++) {
    const a = adj?.get(y);
    const used = usedBetween(reqs, rulesFor(rules, u), `${y}-01-01`, `${y}-12-31`);
    let yearly: number, carried = carriedIn, expired = 0, carryDeadline: string | null = null, carriedLeft = 0;
    if (a?.kind === "opening") {
      yearly = a.days; // an opening balance already includes anything brought in
      carried = 0;
    } else {
      yearly = yearlyDays(u, rules, y, asOf) + (a?.days ?? 0);
      if (carried > 0) {
        carryDeadline = `${y}-${CARRY_DEADLINE}`;
        const usedEarly = usedBetween(reqs, rulesFor(rules, u), `${y}-01-01`, carryDeadline);
        const unusedCarry = Math.max(0, carried - usedEarly);
        if (asOf > carryDeadline) expired = unusedCarry;
        else carriedLeft = unusedCarry;
      }
    }
    const allowance = yearly + carried - expired;
    last = { year: y, yearly, carried, expired, carryDeadline, carriedLeft, allowance, used, left: allowance - used };
    carriedIn = last.left;
  }
  return last;
}

// ---- punches ----
export async function punchesFor(userId: number, from: string, to: string): Promise<Punch[]> {
  const db = await getDb();
  return db
    .select()
    .from(schema.punches)
    .where(and(eq(schema.punches.userId, userId), gte(schema.punches.workDate, from), lte(schema.punches.workDate, to)))
    .orderBy(asc(schema.punches.inAt));
}
export async function punchesInRange(from: string, to: string): Promise<Punch[]> {
  const db = await getDb();
  return db.select().from(schema.punches).where(and(gte(schema.punches.workDate, from), lte(schema.punches.workDate, to))).orderBy(asc(schema.punches.inAt));
}
export async function openPunch(userId: number): Promise<Punch | null> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.punches)
    .where(and(eq(schema.punches.userId, userId), isNull(schema.punches.outAt)))
    .orderBy(desc(schema.punches.inAt))
    .limit(1);
  return rows[0] ?? null;
}

export function punchMinutes(p: Punch, now = new Date()) {
  const end = p.outAt ?? (p.workDate === cairoDate(now) ? now : null);
  if (!end) return 0;
  return Math.max(0, (end.getTime() - p.inAt.getTime()) / 60000);
}

/** Minutes late for a first punch. Pass the person so an afternoon half day starts later. */
export function lateBy(firstIn: Date, s: Settings, who?: { schedule?: unknown } | null) {
  const [h, m] = s.workStart.split(":").map(Number);
  const late = cairoMinutes(firstIn) - (h * 60 + m + s.graceMinutes + startShift(who, cairoDate(firstIn), s.dayHours));
  return late > 0 ? late : 0;
}

export type DayRow = {
  date: string;
  working: boolean;
  punches: Punch[];
  minutes: number;
  firstIn: Date | null;
  lastOut: Date | null;
  missingOut: boolean;
  late: number;
  leave: LeaveRequest | null;
  places: string[];
  /** From the person's own week: a half day, and/or a home day. */
  half: boolean;
  home: boolean;
  /** Afternoon half day: starts halfway through the normal day. */
  pm: boolean;
  /** Late minutes forgiven by an approved late-arrival request. */
  lateExcused: number;
};

/**
 * One row per day of the attendance period (21st to the 20th, up to today) for one person.
 * `lateExcused` is approved late-arrival time per day, taken off that day's late minutes.
 */
export function buildDays(month: string, punches: Punch[], leaves: LeaveRequest[], s: Settings, who?: { schedule?: unknown } | null, lateExcused: Map<string, number> = new Map()): DayRow[] {
  const rules = rulesFor(s, who);
  const { from, to } = periodBounds(month);
  const today = cairoDate();
  const last = to < today ? to : today;
  const out: DayRow[] = [];
  for (let d = from; d <= last; d = addDays(d, 1)) {
    const ps = punches.filter((p) => p.workDate === d);
    const leave = leaves.find((l) => l.status === "approved" && l.startDate <= d && l.endDate >= d) ?? null;
    const firstIn = ps[0]?.inAt ?? null;
    const closed = ps.filter((p) => p.outAt);
    out.push({
      date: d,
      working: isWorkingDay(d, rules),
      punches: ps,
      minutes: ps.reduce((a, p) => a + punchMinutes(p), 0),
      firstIn,
      lastOut: closed.length ? closed[closed.length - 1].outAt : null,
      missingOut: ps.some((p) => !p.outAt && p.workDate !== today),
      late: firstIn ? Math.max(0, lateBy(firstIn, s, who) - (lateExcused.get(d) ?? 0)) : 0,
      lateExcused: firstIn ? Math.min(lateBy(firstIn, s, who), lateExcused.get(d) ?? 0) : 0,
      leave,
      places: [...new Set(ps.map((p) => p.inPlace))],
      half: planFor(who, d).half,
      home: planFor(who, d).mode === "home",
      pm: !!planFor(who, d).pm,
    });
  }
  return out.reverse();
}

export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function placeFor(lat: number | null, lng: number | null, acc: number | null, s: Settings) {
  if (lat == null || lng == null) return "unknown";
  if (s.officeLat == null || s.officeLng == null) return "located";
  const d = distanceM(lat, lng, s.officeLat, s.officeLng);
  return d <= s.officeRadiusM + Math.min(acc ?? 0, 150) ? "office" : "remote";
}
/** How close to the office someone must be to punch when "only inside the office range" is on. */
export type RangeCheck =
  | { ok: true }
  | { ok: false; reason: "no-office" | "no-location" | "far"; meters?: number; limit?: number };

/** GPS wobbles, especially indoors, so we forgive the phone's reported accuracy up to this many metres. */
const GPS_SLACK_M = 75;

export function rangeCheck(lat: number | null, lng: number | null, acc: number | null, s: Settings): RangeCheck {
  if (s.officeLat == null || s.officeLng == null) return { ok: false, reason: "no-office" };
  if (lat == null || lng == null) return { ok: false, reason: "no-location" };
  const d = distanceM(lat, lng, s.officeLat, s.officeLng);
  const forgive = Math.min(Math.max(acc ?? 0, 0), GPS_SLACK_M);
  if (d - forgive <= s.officeRadiusM) return { ok: true };
  return { ok: false, reason: "far", meters: Math.round(d), limit: s.officeRadiusM };
}

export const PLACE_LABEL: Record<string, string> = { home: "From home", office: "At office", qr: "Scanned office QR", remote: "Away from office", unknown: "No location", located: "Location saved", wifi: "Office Wi-Fi" };

/** True when this person has approved work-from-home covering the given day. */
/** Working from home that day: an approved WFH request, or a home day in their own week. */
export async function wfhApproved(userId: number, day: string) {
  const db = await getDb();
  const [who] = await db.select({ schedule: schema.users.schedule }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (planFor(who, day).mode === "home") return true;
  const rows = await db.select({ id: schema.leaveRequests.id }).from(schema.leaveRequests)
    .where(and(eq(schema.leaveRequests.userId, userId), eq(schema.leaveRequests.type, "wfh"), eq(schema.leaveRequests.status, "approved"), lte(schema.leaveRequests.startDate, day), gte(schema.leaveRequests.endDate, day)))
    .limit(1);
  return rows.length > 0;
}

// ---- announcements ----
export async function recentAnnouncements(limit = 50) {
  const db = await getDb();
  const rows = await db.select().from(schema.announcements).orderBy(desc(schema.announcements.pinned), desc(schema.announcements.createdAt)).limit(limit);
  return rows;
}
