import type { LeaveRequest, Reminder } from "@/db/schema";
import { addDays, cairoStamp } from "./time";
import { LEAVE_TYPES, leaveTypeOf } from "./leave";

// Builds iCalendar (.ics) files that Apple Calendar, Google Calendar and Outlook all read.
// Titles hold only the kind of leave: no notes, no reasons.

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 bytes must be folded: a CRLF and a space start the continuation. */
function fold(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "", bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
    cur += ch; bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const ymd = (d: string) => d.replaceAll("-", "");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function titleFor(r: Pick<LeaveRequest, "type" | "half" | "status">) {
  const t = leaveTypeOf(r.type);
  const base = t === "wfh" ? "Working from home" : t === "exam" ? LEAVE_TYPES.exam.label : `${LEAVE_TYPES[t].label} leave`;
  const half = r.half ? " (half day)" : "";
  const waiting = r.status === "pending_manager" || r.status === "pending_ceo" ? " · waiting for approval" : "";
  return `${base}${half}${waiting}`;
}

function eventLines(r: LeaveRequest, host: string) {
  const t = leaveTypeOf(r.type);
  const pending = r.status === "pending_manager" || r.status === "pending_ceo";
  const mod = r.ceoAt ?? r.managerAt ?? r.cancelledAt ?? r.createdAt;
  return [
    "BEGIN:VEVENT",
    `UID:request-${r.id}@${host}`,
    `DTSTAMP:${stamp(mod)}`,
    `LAST-MODIFIED:${stamp(mod)}`,
    `DTSTART;VALUE=DATE:${ymd(r.startDate)}`,
    `DTEND;VALUE=DATE:${ymd(addDays(r.endDate, 1))}`, // all-day events end the day after
    `SUMMARY:${esc(titleFor(r))}`,
    `STATUS:${pending ? "TENTATIVE" : "CONFIRMED"}`,
    `TRANSP:${t === "wfh" ? "TRANSPARENT" : "OPAQUE"}`, // working from home doesn't make you "busy"
    "CATEGORIES:Friendlies",
    "END:VEVENT",
  ];
}

/** A reminder with an alarm: at its time, or 9:00 on the day for all-day ones. */
function reminderLines(r: Reminder, host: string) {
  const when = r.time
    ? [`DTSTART:${stamp(cairoStamp(r.date, r.time))}`, `DTEND:${stamp(new Date(cairoStamp(r.date, r.time).getTime() + 30 * 60000))}`]
    : [`DTSTART;VALUE=DATE:${ymd(r.date)}`, `DTEND;VALUE=DATE:${ymd(addDays(r.date, 1))}`];
  return [
    "BEGIN:VEVENT",
    `UID:reminder-${r.id}@${host}`,
    `DTSTAMP:${stamp(r.createdAt)}`,
    ...when,
    `SUMMARY:${esc(r.title)}`,
    ...(r.note ? [`DESCRIPTION:${esc(r.note)}`] : []),
    "TRANSP:TRANSPARENT",
    "CATEGORIES:Friendlies",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc(r.title)}`,
    `TRIGGER:${r.time ? "PT0S" : "PT9H"}`,
    "END:VALARM",
    "END:VEVENT",
  ];
}

/** Public holidays as all-day events. */
function holidayLines(h: { date: string; name?: string }, host: string) {
  return [
    "BEGIN:VEVENT",
    `UID:holiday-${h.date}@${host}`,
    "DTSTAMP:20260101T000000Z",
    `DTSTART;VALUE=DATE:${ymd(h.date)}`,
    `DTEND;VALUE=DATE:${ymd(addDays(h.date, 1))}`,
    `SUMMARY:${esc(h.name || "Public holiday")}`,
    "TRANSP:TRANSPARENT",
    "CATEGORIES:Friendlies",
    "END:VEVENT",
  ];
}

export function buildCalendar(name: string, requests: LeaveRequest[], host: string, extra: { reminders?: Reminder[]; holidays?: { date: string; name?: string }[] } = {}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Dblshot//Friendlies//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(name)}`,
    "X-WR-TIMEZONE:Africa/Cairo",
    "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
    "X-PUBLISHED-TTL:PT6H",
    ...requests.flatMap((r) => eventLines(r, host)),
    ...(extra.reminders ?? []).flatMap((r) => reminderLines(r, host)),
    ...(extra.holidays ?? []).flatMap((h) => holidayLines(h, host)),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
