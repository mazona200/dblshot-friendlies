import { activeUsers, buildDays, getSettings, PLACE_LABEL, punchesInRange, requestsInRange, type DayRow } from "./data";
import { dayFigures } from "./attendance";
import { LEAVE_TYPES, leaveTypeOf } from "./leave";
import { earlyLeavesInRange, excusesOf } from "./social";
import { cairoDate, cairoTime, fmtDate, periodBounds } from "./time";

/** Minutes as "1:26": spreadsheets read it as a length of time, so columns can be added up. */
const hm = (min: number) => { const m = Math.round(min); return m > 0 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : "0:00"; };

export const DAILY_COLUMNS = ["Employee", "Username", "Team", "Date", "Day", "Status", "Punch in", "Punch out", "Worked (h:mm)", "Expected (h:mm)", "Extra (h:mm)", "Missing (h:mm)", "Excused (h:mm)", "Late (h:mm, info only)", "Place", "All punches", "Notes"];

/** Every person, every day of the period so far, oldest day first. Employees may only ever get their own (`onlyId`). */
export async function dailyFor(month: string, onlyId?: number) {
  const { from, to } = periodBounds(month);
  const today = cairoDate();
  const [s, people, reqs, punches, early] = await Promise.all([getSettings(), activeUsers(), requestsInRange(from, to, ["approved"]), punchesInRange(from, to), earlyLeavesInRange(from, to)]);
  return people.filter((p) => !p.isOwner && !p.noAttendance && (onlyId === undefined || p.id === onlyId)).flatMap((p) => {
    const joined = cairoDate(p.createdAt);
    const excused = excusesOf(early.filter((e) => e.userId === p.id));
    // Real leave wins over a work-from-home request on the same day.
    const leaves = reqs.filter((r) => r.userId === p.id).sort((a, b) => Number(a.type === "wfh") - Number(b.type === "wfh"));
    return buildDays(month, punches.filter((x) => x.userId === p.id), leaves, s, p, excused.late)
      .filter((d) => d.date >= joined || d.punches.length) // days before their account don't count against them
      .reverse()
      .map((d) => ({ person: p, day: d, today: d.date === today, figures: dayFigures(d, s, today, excused.early.get(d.date) ?? 0) }));
  });
}

export function dailyCells({ person, day: d, today, figures: f }: Awaited<ReturnType<typeof dailyFor>>[number]): string[] {
  const leave = d.leave ? LEAVE_TYPES[leaveTypeOf(d.leave.type)].label : null;
  const away = d.leave && d.leave.type !== "wfh" ? `On leave: ${leave}` + (d.leave.half ? " (half day)" : "") : null;
  const status = d.punches.length
    ? !d.working ? "Worked on day off" : f.late > 0 ? "Late" : "On time"
    : !d.working ? "Day off" : away ?? (today ? "Not in yet" : "Absent");
  const open = d.punches.some((x) => !x.outAt);
  const notes = [
    d.missingOut ? "Forgot to punch out: hours not counted until HR fixes it" : today && open ? "Still working" : "",
    d.punches.length && away ? away : "",
    d.leave?.type === "wfh" ? "Work from home" : "",
    d.half && d.working ? "Half-day schedule" : "",
    today && (d.working || d.punches.length) ? "Today isn't finished: extra and missing time come tomorrow" : "",
  ].filter(Boolean).join("; ");
  const time = (n: number) => (d.punches.length || n ? hm(n) : "");
  const last = d.punches.at(-1);
  return [
    person.name, person.username, person.team ?? "", d.date, fmtDate(d.date, { weekday: "long", day: undefined, month: undefined }), status,
    d.firstIn ? cairoTime(d.firstIn) : "", last?.outAt ? cairoTime(last.outAt) : "",
    time(d.minutes), today ? "" : time(f.expected), ...(today || f.open ? ["", "", ""] : [time(f.extra), time(f.missing), time(f.excused)]), time(f.late),
    d.places.map((x) => PLACE_LABEL[x] ?? x).join(" + "),
    d.punches.length > 1 ? d.punches.map((x) => `${cairoTime(x.inAt)} to ${x.outAt ? cairoTime(x.outAt) : "?"}`).join(" | ") : "",
    notes,
  ];
}
