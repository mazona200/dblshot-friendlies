import type { LeaveRequest, Settings } from "@/db/schema";
import { addDays, countWorkingDays } from "./time";
import { fmtN } from "./time";

const counts = (r: LeaveRequest) => r.status === "approved" && (r.type === "annual" || r.type === "casual");

/**
 * One line for the balance card: where the annual balance is heading by Dec 31,
 * from the pace of leave taken so far this year. `left` already subtracts approved future leave.
 */
export function leaveForecast(reqs: LeaveRequest[], s: Settings, today: string, left: number, pending: number): string | null {
  const year = today.slice(0, 4);
  const jan1 = `${year}-01-01`, dec31 = `${year}-12-31`;
  const taken = reqs.filter(counts).reduce((a, r) => a + countWorkingDays(r.startDate, r.endDate, r.half, s, jan1, today), 0);
  const booked = reqs.filter(counts).reduce((a, r) => a + countWorkingDays(r.startDate, r.endDate, r.half, s, addDays(today, 1), dec31), 0);
  const gone = Math.max(1, (Date.parse(today) - Date.parse(jan1)) / 86_400_000);
  const rest = Math.max(0, (Date.parse(dec31) - Date.parse(today)) / 86_400_000);
  const afterPending = left - pending;
  if (afterPending <= 0) return null;
  // Too early in the year, or nothing taken yet: there's no pace to go on.
  if (gone < 45 || taken === 0) {
    return rest < 60 ? `${fmtN(afterPending)} days still to use this year. What you don't use moves to next year.` : null;
  }
  const expected = Math.max(0, (taken / gone) * rest - booked);
  const end = Math.round((afterPending - expected) * 2) / 2;
  if (end <= 0) return `At your usual pace you'll use all your days by the end of the year.`;
  return `At your usual pace you'll end ${year} with about ${fmtN(end)} ${end === 1 ? "day" : "days"} left. Plan them in.`;
}
