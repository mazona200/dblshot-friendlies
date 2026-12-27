import { activeUsers, getSettings, lateBy, punchesInRange, punchMinutes, requestsInRange } from "./data";
import { leaveTypeOf } from "./leave";
import { earlyLeavesInRange, excusesOf } from "./social";
import { addDays, cairoDate, countWorkingDays, isWorkingDay, periodBounds } from "./time";
import { planFor, rulesFor } from "./schedule";

/** "Leek wa el 3aleek" (what you're owed and what you owe): one row per employee per period (21st to the 20th). */
export type PayrollRow = {
  id: number;
  name: string;
  username: string;
  team: string | null;
  workingDays: number;
  present: number;
  /** minutes they were expected to work so far (working days minus leave) */
  expected: number;
  worked: number;
  overtime: number;
  short: number;
  /** Short time forgiven by the monthly early-leave allowance. */
  earlyLeave: number;
  /** Late time forgiven by approved late-arrival requests (same allowance). */
  lateExcused: number;
  lateDays: number;
  lateMin: number;
  /** Late minus overtime, and overtime minus late (each never below zero). */
  netLate: number;
  netOvertime: number;
  weekendDays: number;
  annual: number;
  casual: number;
  sick: number;
  wfh: number;
  exam: number;
  unpaid: number;
  other: number;
  noRecord: number;
  missingOut: number;
  /** days with a punch made from home (no location / QR) */
  homeDays: number;
  waiting: number;
};

export type Fmt = "days" | "dur";
export const PAYROLL_COLUMNS: { key: keyof PayrollRow; label: string; fmt: Fmt; group: "time" | "leave" | "flags" }[] = [
  { key: "workingDays", label: "Working days", fmt: "days", group: "time" },
  { key: "present", label: "Present", fmt: "days", group: "time" },
  { key: "expected", label: "Expected", fmt: "dur", group: "time" },
  { key: "worked", label: "Worked", fmt: "dur", group: "time" },
  { key: "overtime", label: "Overtime", fmt: "dur", group: "time" },
  { key: "short", label: "Short", fmt: "dur", group: "time" },
  { key: "earlyLeave", label: "Early leave used", fmt: "dur", group: "time" },
  { key: "lateExcused", label: "Late arrival used", fmt: "dur", group: "time" },
  { key: "weekendDays", label: "Days on weekend / holiday", fmt: "days", group: "time" },
  { key: "lateDays", label: "Late days", fmt: "days", group: "time" },
  { key: "lateMin", label: "Late total", fmt: "dur", group: "time" },
  { key: "netLate", label: "Late after overtime", fmt: "dur", group: "time" },
  { key: "netOvertime", label: "Overtime after late", fmt: "dur", group: "time" },
  { key: "annual", label: "Annual", fmt: "days", group: "leave" },
  { key: "casual", label: "Casual", fmt: "days", group: "leave" },
  { key: "sick", label: "Sick", fmt: "days", group: "leave" },
  { key: "wfh", label: "WFH", fmt: "days", group: "leave" },
  { key: "exam", label: "Exam", fmt: "days", group: "leave" },
  { key: "unpaid", label: "Unpaid", fmt: "days", group: "leave" },
  { key: "other", label: "Other", fmt: "days", group: "leave" },
  { key: "homeDays", label: "Punched from home", fmt: "days", group: "flags" },
  { key: "noRecord", label: "No record", fmt: "days", group: "flags" },
  { key: "missingOut", label: "No punch-out", fmt: "days", group: "flags" },
  { key: "waiting", label: "Waiting", fmt: "days", group: "flags" },
];

/** Everyone's rows, or just one person's when `onlyId` is given (employees may only ever get their own). */
export async function payrollFor(month: string, onlyId?: number): Promise<PayrollRow[]> {
  const s = await getSettings();
  const { from, to } = periodBounds(month);
  const today = cairoDate();
  const lastCounted = to < today ? to : addDays(today, -1); // today isn't over yet
  const dayMin = s.dayHours * 60;
  const [people, reqs, punches, early] = await Promise.all([activeUsers(), requestsInRange(from, to), punchesInRange(from, to), earlyLeavesInRange(from, to)]);
  const tracked = people.filter((p) => !p.isOwner && !p.noAttendance && (onlyId === undefined || p.id === onlyId));

  return tracked.map((p) => {
    const rules = rulesFor(s, p);
    const mine = reqs.filter((r) => r.userId === p.id);
    const approved = mine.filter((r) => r.status === "approved");
    const ps = punches.filter((x) => x.userId === p.id);
    const row: PayrollRow = {
      id: p.id, name: p.name, username: p.username, team: p.team,
      workingDays: countWorkingDays(from, to, false, rules),
      present: 0, expected: 0, worked: 0, overtime: 0, short: 0, earlyLeave: 0, lateExcused: 0, lateDays: 0, lateMin: 0, netLate: 0, netOvertime: 0, weekendDays: 0,
      annual: 0, casual: 0, sick: 0, wfh: 0, exam: 0, unpaid: 0, other: 0,
      noRecord: 0, missingOut: 0, homeDays: 0, waiting: 0,
    };
    for (const r of mine) {
      if (r.status === "approved") row[leaveTypeOf(r.type)] += countWorkingDays(r.startDate, r.endDate, r.half, rules, from, to);
      else if (r.status === "pending_manager" || r.status === "pending_ceo") row.waiting++;
    }
    const days = new Set(ps.map((x) => x.workDate));
    row.present = days.size;
    row.homeDays = new Set(ps.filter((x) => x.inPlace === "home" || x.outPlace === "home").map((x) => x.workDate)).size;
    row.worked = Math.round(ps.reduce((a, x) => a + punchMinutes(x), 0));
    const excused = excusesOf(early.filter((e) => e.userId === p.id));
    for (const d of days) {
      const first = ps.find((x) => x.workDate === d);
      const rawLate = first ? lateBy(first.inAt, s, p) : 0;
      const lateOff = Math.min(rawLate, excused.late.get(d) ?? 0);
      row.lateExcused += lateOff;
      const late = rawLate - lateOff;
      if (late > 0 && isWorkingDay(d, rules)) { row.lateDays++; row.lateMin += late; }
      if (ps.some((x) => x.workDate === d && !x.outAt) && d < today) row.missingOut++;
    }
    // Day by day up to yesterday: expected time, overtime and short time.
    // Days before their account existed don't count against them.
    const joined = cairoDate(p.createdAt);
    const start = joined > from ? joined : from;
    for (let d = from; d <= lastCounted; d = addDays(d, 1)) {
      const mins = ps.filter((x) => x.workDate === d).reduce((a, x) => a + punchMinutes(x), 0);
      const leave = approved.find((r) => r.type !== "wfh" && r.startDate <= d && r.endDate >= d);
      if (!isWorkingDay(d, rules)) {
        if (mins > 0) { row.overtime += mins; row.weekendDays++; }
        continue;
      }
      if (d < start && !days.has(d)) continue;
      const full = planFor(p, d).half ? dayMin / 2 : dayMin;
      const target = leave ? (leave.half ? full / 2 : 0) : full;
      row.expected += target;
      if (!days.has(d)) {
        if (!leave) row.noRecord++;
        if (target) row.short += target;
        continue;
      }
      if (mins > target) row.overtime += mins - target;
      else {
        // Early leave they took that day covers short time, up to what they booked.
        const booked = excused.early.get(d) ?? 0;
        const forgiven = Math.min(booked, target - mins);
        row.earlyLeave += forgiven;
        row.short += target - mins - forgiven;
      }
    }
    row.expected = Math.round(row.expected);
    row.overtime = Math.round(row.overtime);
    row.short = Math.round(row.short);
    row.earlyLeave = Math.round(row.earlyLeave);
    // Overtime pays back late time first; only what's left over counts either way.
    row.netLate = Math.max(0, row.lateMin - row.overtime);
    row.netOvertime = Math.max(0, row.overtime - row.lateMin);
    return row;
  });
}
