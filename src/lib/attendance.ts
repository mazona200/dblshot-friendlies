import { clock12 } from "./time";
import type { Settings } from "@/db/schema";
import type { DayRow } from "./data";
import { punchMinutes } from "./data";
import { cairoMinutes } from "./time";

/** Minutes of work expected on a day: a full day, half on a half-day leave, none on leave/off days. */
export function expectedMinutes(d: DayRow, s: Settings) {
  if (!d.working) return 0;
  const dayMin = (s.dayHours * 60) / (d.half ? 2 : 1);
  if (d.leave && d.leave.type !== "wfh") return d.leave.half ? dayMin / 2 : 0;
  return dayMin;
}

export type DayFigures = {
  expected: number;
  /** Minutes after the start time plus grace. For information: the same minutes are already inside `missing`. */
  late: number;
  /** Worked beyond the expected hours. */
  extra: number;
  /** Not worked, on a day they came in and punched out. */
  missing: number;
  /** Missing time forgiven by approved late arrivals and early leaves. */
  excused: number;
  /** Didn't come and had no leave: 1, or half on a half-day leave. */
  absent: number;
  /** Forgot to punch out, so the hours aren't known until HR fixes it. */
  open: boolean;
};

/**
 * One day of Leek wa el 3aleek. The only place these rules live, so every page and download agrees.
 * Each minute counts once: coming late only shows up as missing time, and staying longer the same day clears it.
 * Today isn't over, so only its lateness counts.
 */
export function dayFigures(d: DayRow, s: Settings, today: string, earlyBooked = 0): DayFigures {
  const none = { expected: 0, late: d.working ? d.late : 0, extra: 0, missing: 0, excused: 0, absent: 0, open: false };
  if (d.date >= today) return none;
  const expected = expectedMinutes(d, s);
  if (!d.punches.length) return { ...none, expected, absent: expected ? (d.leave?.half && d.leave.type !== "wfh" ? 0.5 : 1) : 0 };
  const gap = Math.round(expected - d.minutes);
  if (d.missingOut) return { ...none, expected, extra: Math.max(0, -gap), open: true };
  // An approved late arrival also covers the grace minutes before "late" starts.
  const booked = earlyBooked + (d.working && d.lateExcused ? d.lateExcused + s.graceMinutes : 0);
  const excused = Math.min(booked, Math.max(0, gap));
  return { ...none, expected, extra: Math.max(0, -gap), missing: Math.max(0, gap) - excused, excused };
}

export type MonthSummary = {
  workingDays: number;
  present: number;
  lateDays: number;
  lateTotal: number;
  avgLate: number;
  worstLate: { date: string; minutes: number } | null;
  onTime: number;
  onTimeRate: number | null;
  avgArrival: number | null;
  streak: number;
  worked: number;
  expected: number;
  /** All extra time, and all missing time, day by day. */
  extra: number;
  missing: number;
  /** What's left after one covers the other: only one of these is ever above zero. */
  leek: number;
  aaleek: number;
  /** Missing time forgiven by approved late arrivals and early leaves. */
  excused: number;
  /** Days worked on a weekend, holiday or day off. */
  offDays: number;
  noRecord: number;
  missingOut: number;
};

/**
 * One person's month at a glance. Days before they joined don't count against them;
 * today counts for lateness and hours, but not for extra, missing or absent time (it isn't over).
 */
export function summarizeMonth(days: DayRow[], s: Settings, today: string, joined: string, early: Map<string, number> = new Map()): MonthSummary {
  const counted = days.filter((d) => d.date >= joined || d.punches.length);
  const working = counted.filter((d) => d.working);
  const presentDays = working.filter((d) => d.punches.length);
  const late = presentDays.filter((d) => d.late > 0);
  const lateTotal = late.reduce((a, d) => a + d.late, 0);
  const worst = late.reduce<DayRow | null>((w, d) => (!w || d.late > w.late ? d : w), null);
  const arrivals = presentDays.map((d) => cairoMinutes(d.firstIn!));

  let worked = 0, expected = 0, extra = 0, missing = 0, excused = 0, noRecord = 0, missingOut = 0, offDays = 0;
  for (const d of counted) {
    const f = dayFigures(d, s, today, early.get(d.date) ?? 0);
    worked += d.minutes;
    expected += f.expected;
    extra += f.extra;
    missing += f.missing;
    excused += f.excused;
    noRecord += f.absent;
    if (f.open) missingOut++;
    if (!d.working && d.minutes > 0 && d.date < today) offDays++;
  }

  // On-time streak: most recent working days first, stop at the first late or missed day.
  let streak = 0;
  for (const d of [...working].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    if (d.leave && d.leave.type !== "wfh") continue;
    if (!d.punches.length) { if (d.date === today) continue; break; }
    if (d.late > 0) break;
    streak++;
  }

  const balance = extra - missing;
  return {
    workingDays: working.length,
    present: presentDays.length,
    lateDays: late.length,
    lateTotal,
    avgLate: late.length ? Math.round(lateTotal / late.length) : 0,
    worstLate: worst ? { date: worst.date, minutes: worst.late } : null,
    onTime: presentDays.length - late.length,
    onTimeRate: presentDays.length ? Math.round(((presentDays.length - late.length) / presentDays.length) * 100) : null,
    avgArrival: arrivals.length ? Math.round(arrivals.reduce((a, b) => a + b, 0) / arrivals.length) : null,
    streak,
    worked: Math.round(worked),
    expected: Math.round(expected),
    extra,
    missing,
    leek: Math.max(0, balance),
    aaleek: Math.max(0, -balance),
    excused,
    offDays,
    noRecord,
    missingOut,
  };
}

export type TodayStatus =
  | { kind: "off"; label: string }
  | { kind: "not-in"; startsAt: string; lateNow: number }
  | { kind: "in" | "left"; firstIn: Date; lastOut: Date | null; late: number; worked: number; fullDayAt: number; early: number };

/** What today looks like for one person, right now. */
export function todayStatus(d: DayRow | undefined, s: Settings, now = new Date()): TodayStatus {
  if (!d) return { kind: "off", label: "Nothing recorded" };
  if (d.leave && d.leave.type !== "wfh" && !d.punches.length) return { kind: "off", label: d.leave.half ? "Half day off" : "On leave today" };
  if (!d.working && !d.punches.length) return { kind: "off", label: "Day off" };
  const [h, m] = s.workStart.split(":").map(Number);
  const start = h * 60 + m + (d.pm ? Math.round((s.dayHours * 60) / 2) : 0);
  if (!d.punches.length) {
    const lateNow = Math.max(0, cairoMinutes(now) - (start + s.graceMinutes));
    return { kind: "not-in", startsAt: s.workStart, lateNow };
  }
  const open = d.punches.some((p) => !p.outAt);
  const worked = d.punches.reduce((a, p) => a + punchMinutes(p, now), 0);
  const arrived = cairoMinutes(d.firstIn!);
  return {
    kind: open ? "in" : "left",
    firstIn: d.firstIn!,
    lastOut: d.lastOut,
    late: d.late,
    worked: Math.round(worked),
    fullDayAt: arrived + (s.dayHours * 60) / (d.half ? 2 : 1),
    early: Math.max(0, start - arrived),
  };
}

/** "10:07" from minutes after midnight. */
/** Minutes since midnight as a 12-hour clock time, e.g. "1:05 PM". */
export const hhmm = (min: number) => clock12(min);

/** Last day of the month to make up missing time with extra time. Attendance is settled after it. */
export const COVER_BY_DAY = 20;
