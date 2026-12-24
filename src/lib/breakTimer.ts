// Today's 30-minute break, saved on this device. Used by the Break room timer and the Home card.

export const BREAK_TOTAL = 30 * 60; // seconds of break per day
const breakKey = () => `break-day:${new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" })}`;
export type BreakDay = { used: number; since: number | null };
export const readBreak = (): BreakDay => {
  try { return (JSON.parse(localStorage.getItem(breakKey()) ?? "null") as BreakDay | null) ?? { used: 0, since: null }; } catch { return { used: 0, since: null }; }
};
export const saveBreak = (b: BreakDay) => { try { localStorage.setItem(breakKey(), JSON.stringify(b)); } catch {} };
export const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
