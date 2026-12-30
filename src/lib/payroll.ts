import { summarizeMonth } from "./attendance";
import { activeUsers, buildDays, getSettings, punchesInRange, requestsInRange } from "./data";
import { leaveTypeOf } from "./leave";
import { rulesFor } from "./schedule";
import { earlyLeavesInRange, excusesOf } from "./social";
import { cairoDate, countWorkingDays, periodBounds } from "./time";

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
  /** All extra time and all missing time so far. */
  extra: number;
  missing: number;
  /** Extra minus missing: in their favour (leek), or against them (aaleek). Only one is ever above zero. */
  leek: number;
  aaleek: number;
  /** Missing time forgiven by approved late arrivals and early leaves. */
  excused: number;
  /** For information: the same minutes are already inside `missing`. */
  lateDays: number;
  lateMin: number;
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
  { key: "extra", label: "Extra", fmt: "dur", group: "time" },
  { key: "missing", label: "Missing", fmt: "dur", group: "time" },
  { key: "leek", label: "Leek (extra left)", fmt: "dur", group: "time" },
  { key: "aaleek", label: "3aleek (missing left)", fmt: "dur", group: "time" },
  { key: "excused", label: "Excused", fmt: "dur", group: "time" },
  { key: "weekendDays", label: "Days off worked", fmt: "days", group: "time" },
  { key: "lateDays", label: "Late days", fmt: "days", group: "time" },
  { key: "lateMin", label: "Late (info only)", fmt: "dur", group: "time" },
  { key: "annual", label: "Annual", fmt: "days", group: "leave" },
  { key: "casual", label: "Casual", fmt: "days", group: "leave" },
  { key: "sick", label: "Sick", fmt: "days", group: "leave" },
  { key: "wfh", label: "WFH", fmt: "days", group: "leave" },
  { key: "exam", label: "Exam", fmt: "days", group: "leave" },
  { key: "unpaid", label: "Unpaid", fmt: "days", group: "leave" },
  { key: "other", label: "Other", fmt: "days", group: "leave" },
  { key: "homeDays", label: "Punched from home", fmt: "days", group: "flags" },
  { key: "noRecord", label: "Absent", fmt: "days", group: "flags" },
  { key: "missingOut", label: "Forgot punch-out", fmt: "days", group: "flags" },
  { key: "waiting", label: "Waiting", fmt: "days", group: "flags" },
];

/** Everyone's rows, or just one person's when `onlyId` is given (employees may only ever get their own). */
export async function payrollFor(month: string, onlyId?: number): Promise<PayrollRow[]> {
  const s = await getSettings();
  const { from, to } = periodBounds(month);
  const today = cairoDate();
  const [people, reqs, punches, early] = await Promise.all([activeUsers(), requestsInRange(from, to), punchesInRange(from, to), earlyLeavesInRange(from, to)]);
  const tracked = people.filter((p) => !p.isOwner && !p.noAttendance && (onlyId === undefined || p.id === onlyId));

  return tracked.map((p) => {
    const rules = rulesFor(s, p);
    const mine = reqs.filter((r) => r.userId === p.id);
    const ps = punches.filter((x) => x.userId === p.id);
    const excused = excusesOf(early.filter((e) => e.userId === p.id));
    // Real leave wins over a work-from-home request on the same day.
    const leaves = mine.filter((r) => r.status === "approved").sort((a, b) => Number(a.type === "wfh") - Number(b.type === "wfh"));
    const m = summarizeMonth(buildDays(month, ps, leaves, s, p, excused.late), s, today, cairoDate(p.createdAt), excused.early);
    const row: PayrollRow = {
      id: p.id, name: p.name, username: p.username, team: p.team,
      workingDays: countWorkingDays(from, to, false, rules),
      present: new Set(ps.map((x) => x.workDate)).size,
      expected: m.expected, worked: m.worked, extra: m.extra, missing: m.missing, leek: m.leek, aaleek: m.aaleek, excused: m.excused,
      lateDays: m.lateDays, lateMin: m.lateTotal, weekendDays: m.offDays,
      annual: 0, casual: 0, sick: 0, wfh: 0, exam: 0, unpaid: 0, other: 0,
      noRecord: m.noRecord, missingOut: m.missingOut,
      homeDays: new Set(ps.filter((x) => x.inPlace === "home" || x.outPlace === "home").map((x) => x.workDate)).size,
      waiting: 0,
    };
    for (const r of mine) {
      if (r.status === "approved") row[leaveTypeOf(r.type)] += countWorkingDays(r.startDate, r.endDate, r.half, rules, from, to);
      else if (r.status === "pending_manager" || r.status === "pending_ceo") row.waiting++;
    }
    return row;
  });
}
