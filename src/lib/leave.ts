import { addDays, countWorkingDays, isWorkingDay, type DayRules } from "./time";

export const LEAVE_TYPES = {
  annual: { label: "Annual", hint: "Planned time off. Comes out of your yearly balance." },
  casual: { label: "Casual", hint: "Short-notice day off, up to 2 days in a row. Also comes out of your annual balance." },
  sick: { label: "Sick", hint: "Log it even after the fact, so it's on record. Mention a doctor's note if you have one." },
  wfh: { label: "Work from home", hint: "You're working, just not at the office. Uses no balance. Still punch in and out." },
  exam: { label: "Exam day off", hint: "For the day of an exam. Doesn't come out of your annual balance. Put the subject in the note." },
  unpaid: { label: "Unpaid", hint: "Time off that doesn't come out of your annual balance." },
  other: { label: "Other", hint: "Bereavement or anything else. Tell your manager what it is in the note." },
} as const;

export type LeaveType = keyof typeof LEAVE_TYPES;
export const leaveTypeOf = (t: string): LeaveType => (t in LEAVE_TYPES ? (t as LeaveType) : "other");

export const STATUS_LABEL: Record<string, string> = {
  pending_manager: "With manager",
  pending_ceo: "With CEO",
  approved: "Approved",
  rejected: "Declined",
  cancelled: "Cancelled",
};
export const STATUS_CLASS: Record<string, string> = {
  pending_manager: "s-pending",
  pending_ceo: "s-pending",
  approved: "s-approved",
  rejected: "s-rejected",
  cancelled: "s-withdrawn",
};
export const isPending = (s: string) => s === "pending_manager" || s === "pending_ceo";

/** Most casual days in a row (Egypt Labour Law 14/2025, art. 128). */
export const CASUAL_IN_A_ROW = 2;
export const CASUAL_ROW_ERROR = `Casual leave is up to ${CASUAL_IN_A_ROW} days in a row. Use annual leave for longer time off.`;

export type Span = { startDate: string; endDate: string; half: boolean };
/** Most days someone can pick one by one in a single send. */
export const MAX_PICKED = 31;
/** Turns days picked one by one into requests: neighbouring days join up, and half days always stay on their own. */
export function spansOf(dates: string[], half: boolean): Span[] {
  const out: Span[] = [];
  for (const d of [...new Set(dates)].sort()) {
    const last = out.at(-1);
    if (last && !half && addDays(last.endDate, 1) === d) last.endDate = d;
    else out.push({ startDate: d, endDate: d, half });
  }
  return out;
}

/** Working days of casual leave in a row once `req` is added to the person's other casual requests. Days off in between don't break the row. */
export function casualRun(req: Span, others: Span[], rules: DayRules): number {
  let total = countWorkingDays(req.startDate, req.endDate, req.half, rules);
  for (const step of [-1, 1]) {
    let day = step < 0 ? req.startDate : req.endDate;
    // At most two weeks each way: far more than the limit needs, even across a long holiday.
    for (let i = 0; i < 14; i++) {
      day = addDays(day, step);
      if (!isWorkingDay(day, rules)) continue;
      const o = others.find((r) => r.startDate <= day && r.endDate >= day);
      if (!o) break;
      total += o.half ? 0.5 : 1;
    }
  }
  return total;
}
