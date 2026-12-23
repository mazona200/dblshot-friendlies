// Meeting room rules shared by the page and the server. Times are minutes since midnight, Cairo time.

export const ROOM_DAYS = 14;
export const ROOM_STEP = 15;
export const ROOM_LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240];
export type Slot = { startMin: number; endMin: number };

/** The room can be booked from an hour before work starts until three hours after a normal day ends. */
export function roomHours(s: { workStart: string; dayHours: number }): { open: number; close: number } {
  const [h, m] = s.workStart.split(":").map(Number);
  const start = h * 60 + (m || 0);
  return { open: Math.max(0, Math.floor(start / 60) * 60 - 60), close: Math.min(1440, Math.ceil(start / 60 + s.dayHours) * 60 + 180) };
}

/** The free stretches of a day. `from` cuts off what has already passed (rounded down to the current quarter hour). */
export function freeGaps(booked: Slot[], open: number, close: number, from = 0): Slot[] {
  const gaps: Slot[] = [];
  let at = Math.max(open, Math.floor(from / ROOM_STEP) * ROOM_STEP);
  for (const b of [...booked].sort((x, y) => x.startMin - y.startMin)) {
    if (b.endMin <= at) continue;
    if (b.startMin - at >= ROOM_STEP) gaps.push({ startMin: at, endMin: Math.min(b.startMin, close) });
    // A meeting that was ended early can stop at any minute; start the next one on a quarter hour.
    at = Math.max(at, Math.ceil(b.endMin / ROOM_STEP) * ROOM_STEP);
  }
  if (close - at >= ROOM_STEP) gaps.push({ startMin: at, endMin: close });
  return gaps;
}

/** What's wrong with a requested time, or null when it's fine. */
export function roomProblem(date: string, slot: Slot, now: { today: string; last: string; minute: number }, hours: { open: number; close: number }): string | null {
  const { startMin, endMin } = slot, long = endMin - startMin;
  if (!Number.isInteger(startMin) || !Number.isInteger(endMin) || startMin % ROOM_STEP || !ROOM_LENGTHS.includes(long)) return "Pick a start time and how long you need.";
  if (date < now.today || date > now.last) return `You can book up to ${ROOM_DAYS} days ahead.`;
  if (startMin < hours.open || endMin > hours.close) return "The room can't be booked at that time.";
  if (date === now.today && startMin <= now.minute - ROOM_STEP) return "That time has already passed.";
  return null;
}
