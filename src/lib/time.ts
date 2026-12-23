// Dates are handled as "YYYY-MM-DD" strings in Cairo local time.
export const TZ = "Africa/Cairo";
export const DAY = 86_400_000;
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const isISO = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const toT = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const toISO = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => toISO(toT(s) + n * DAY);

/** A date that exists: "2027-02-31" is written correctly but isn't one. */
export const isRealDay = (s: unknown): s is string => isISO(s) && toISO(toT(s)) === s;

export function cairoDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
/** 24-hour "13:05", for form fields and maths. People see clock12 / cairoTime. */
export function cairoTime24(d: Date): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}
/** Minutes since midnight, Cairo time. */
export function cairoMinutes(d: Date): number {
  const [h, m] = cairoTime24(d).split(":").map(Number);
  return (h % 24) * 60 + m;
}
/** The way people say it in Egypt: "1:05 PM", not "13:05". Takes minutes since midnight. */
export function clock12(min: number): string {
  const t = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60), m = t % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
/** "10:00" (a setting) → "10:00 AM". */
export function fmtClock(hm: string): string {
  const [h, m] = hm.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? clock12(h * 60 + m) : hm;
}
/** A moment as Cairo clock time, 12-hour: "1:05 PM". */
export function cairoTime(d: Date | null | undefined): string {
  if (!d) return "–";
  return clock12(cairoMinutes(d));
}
export function cairoHour(d: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hour12: false }).format(d));
}

export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Date(toT(s)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC", ...opts });
}
export function fmtRange(a: string, b: string) {
  if (a === b) return fmtDate(a);
  const sameYear = a.slice(0, 4) === b.slice(0, 4);
  return `${fmtDate(a)} → ${fmtDate(b)}${sameYear ? "" : " " + b.slice(0, 4)}`;
}
export function fmtStamp(d: Date | null | undefined) {
  if (!d) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(d);
}
export const fmtN = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
export function fmtDays(n: number) {
  if (n === 0.5) return "Half day";
  return `${fmtN(n)} ${n === 1 ? "day" : "days"}`;
}
export function fmtHours(minutes: number) {
  if (minutes <= 0) return "0h";
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${String(m).padStart(2, "0")}m` : `${h}h`;
}

/** Lateness / overtime as "45m", "1h", "2h 05m". */
export function fmtDuration(minutes: number) {
  const m = Math.round(minutes);
  if (m <= 0) return "0m";
  const h = Math.floor(m / 60), r = m % 60;
  if (!h) return `${r}m`;
  return r ? `${h}h ${String(r).padStart(2, "0")}m` : `${h}h`;
}

export type DayRules = { weekend: number[]; holidays: { date: string }[] };

export function isWorkingDay(s: string, rules: DayRules) {
  const wd = new Date(toT(s)).getUTCDay();
  if (rules.weekend.includes(wd)) return false;
  return !rules.holidays.some((h) => h.date === s);
}

/** Working days between start and end (inclusive), optionally clipped to [from, to]. */
export function countWorkingDays(
  start: string,
  end: string,
  half: boolean,
  rules: DayRules,
  from?: string,
  to?: string,
): number {
  if (!isISO(start) || !isISO(end)) return 0;
  let a = toT(start);
  let b = toT(end);
  if (b < a || b - a > 400 * DAY) return 0;
  if (from) a = Math.max(a, toT(from));
  if (to) b = Math.min(b, toT(to));
  if (b < a) return 0;
  const hol = new Set(rules.holidays.map((h) => h.date));
  let n = 0;
  for (let t = a; t <= b; t += DAY) {
    if (rules.weekend.includes(new Date(t).getUTCDay()) || hol.has(toISO(t))) continue;
    n++;
  }
  if (half && start === end) return n ? 0.5 : 0;
  return n;
}

export function monthBounds(month: string) {
  const [y, m] = month.split("-").map(Number);
  return { from: `${month}-01`, to: toISO(Date.UTC(y, m, 0)) };
}
/**
 * Attendance runs from the 21st to the 20th. A period is named by the month it ends in:
 * "2026-12" is 21 Nov 2026 to 20 Dec 2026. Late time, overtime, the early/late allowance and
 * Leek wa el 3aleek all reset after the 20th.
 */
export const PERIOD_END_DAY = 20;
export function periodBounds(month: string) {
  return { from: `${shiftMonth(month, -1)}-${String(PERIOD_END_DAY + 1).padStart(2, "0")}`, to: `${month}-${String(PERIOD_END_DAY).padStart(2, "0")}` };
}
/** The period a day belongs to: the 21st onwards counts towards next month's period. */
export function periodOf(day: string) {
  return Number(day.slice(8)) > PERIOD_END_DAY ? shiftMonth(day.slice(0, 7), 1) : day.slice(0, 7);
}
/** "21 Nov – 20 Dec 2026" */
export function fmtPeriod(month: string) {
  const { from, to } = periodBounds(month);
  const f = (d: string, y: boolean) => new Date(toT(d)).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}), timeZone: "UTC" });
  return `${f(from, from.slice(0, 4) !== to.slice(0, 4))} – ${f(to, true)}`;
}
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}$/.test(s);
export function fmtMonth(month: string) {
  return new Date(toT(month + "-01")).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}
export function shiftMonth(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** A Date for "HH:MM" Cairo local time on a given YYYY-MM-DD. */
export function cairoStamp(date: string, hhmm: string): Date {
  const guess = new Date(`${date}T${hhmm}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" }).formatToParts(guess);
  const m = parts.find((x) => x.type === "timeZoneName")?.value.match(/GMT([+-]\d+)(?::(\d+))?/);
  const offsetMin = m ? Number(m[1]) * 60 + Math.sign(Number(m[1])) * Number(m[2] ?? 0) : 120;
  return new Date(guess.getTime() - offsetMin * 60000);
}
