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
  overtime: number;
  /** Late time left after overtime pays it back, and overtime left after covering late time. */
  netLate: number;
  netOvertime: number;
  short: number;
  /** Short time covered by booked early leave. */
  earlyLeave: number;
  noRecord: number;
  missingOut: number;
};

/**
 * One person's month at a glance. Days before they joined don't count against them;
 * today counts for lateness and hours, but not for "short" or "no record" (it isn't over).
 */
export function summarizeMonth(days: DayRow[], s: Settings, today: string, joined: string, early: Map<string, number> = new Map()): MonthSummary {
  const counted = days.filter((d) => d.date >= joined || d.punches.length);
  const working = counted.filter((d) => d.working);
  const presentDays = working.filter((d) => d.punches.length);
  const late = presentDays.filter((d) => d.late > 0);
  const lateTotal = late.reduce((a, d) => a + d.late, 0);
  const worst = late.reduce<DayRow | null>((w, d) => (!w || d.late > w.late ? d : w), null);
  const arrivals = presentDays.map((d) => cairoMinutes(d.firstIn!));

  let worked = 0, expected = 0, overtime = 0, short = 0, earlyLeave = 0, noRecord = 0, missingOut = 0;
  for (const d of counted) {
    worked += d.minutes;
    if (d.missingOut) missingOut++;
    if (d.date >= today) continue; // today isn't over yet
    const target = expectedMinutes(d, s);
    expected += target;
    if (!d.working) { overtime += d.minutes; continue; }
    if (!d.punches.length) {
      if (target > 0 && d.date >= joined) { noRecord++; short += target; }
      continue;
    }
    if (d.minutes > target) overtime += d.minutes - target;
    else {
      const forgiven = Math.min(early.get(d.date) ?? 0, target - d.minutes);
      earlyLeave += forgiven;
      short += target - d.minutes - forgiven;
    }
  }

  // On-time streak: most recent working days first, stop at the first late or missed day.
  let streak = 0;
  for (const d of [...working].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    if (d.leave && d.leave.type !== "wfh") continue;
    if (!d.punches.length) { if (d.date === today) continue; break; }
    if (d.late > 0) break;
    streak++;
  }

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
    overtime: Math.round(overtime),
    netLate: Math.max(0, lateTotal - Math.round(overtime)),
    netOvertime: Math.max(0, Math.round(overtime) - lateTotal),
    short: Math.round(short),
    earlyLeave: Math.round(earlyLeave),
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

/** Last day of the month to make up late time with overtime. Attendance is settled after it. */
export const COVER_BY_DAY = 20;
