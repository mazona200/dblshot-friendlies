import { toT, type DayRules } from "./time";

/** How one person works on one weekday. Anything not set is a normal full day at the office. */
/** `pm`: an afternoon half day (starts halfway through the normal day). */
export type DayPlan = { mode: "office" | "home" | "off"; half: boolean; pm?: boolean };
/** Keyed by weekday number as a string, "0" = Sunday … "6" = Saturday. */
export type WeekSchedule = Record<string, DayPlan>;

export const NORMAL: DayPlan = { mode: "office", half: false };

/** Form values, in the order shown. */
export const PLAN_OPTIONS = [
  { value: "office", label: "Office, full day" },
  { value: "office-half", label: "Office, morning half" },
  { value: "office-half-pm", label: "Office, afternoon half" },
  { value: "home", label: "Home, full day" },
  { value: "home-half", label: "Home, morning half" },
  { value: "home-half-pm", label: "Home, afternoon half" },
  { value: "off", label: "Day off" },
] as const;

export const planValue = (p: DayPlan) => (p.mode === "off" ? "off" : p.half ? `${p.mode}-half${p.pm ? "-pm" : ""}` : p.mode);
export function parsePlan(v: string): DayPlan | null {
  if (v === "off") return { mode: "off", half: false };
  const [mode, half, pm] = v.split("-");
  if (mode !== "office" && mode !== "home") return null;
  return half === "half" ? { mode, half: true, ...(pm === "pm" ? { pm: true } : {}) } : { mode, half: false };
}

type HasSchedule = { schedule?: unknown } | null | undefined;

export function scheduleOf(u: HasSchedule): WeekSchedule {
  const s = u?.schedule;
  return s && typeof s === "object" ? (s as WeekSchedule) : {};
}

export function planFor(u: HasSchedule, date: string): DayPlan {
  const wd = new Date(toT(date)).getUTCDay();
  return (scheduleOf(u) as Partial<WeekSchedule>)[String(wd)] ?? NORMAL;
}

/** The company rules, with this person's own days off added to the weekend. */
export function rulesFor<T extends DayRules>(rules: T, u: HasSchedule): T {
  const off = Object.entries(scheduleOf(u)).filter(([, p]) => p?.mode === "off").map(([d]) => Number(d));
  return off.length ? { ...rules, weekend: [...new Set([...rules.weekend, ...off])] } : rules;
}

/** Short text like "Mon: home, half day · Wed: off", or "" for a normal week. */
export function scheduleSummary(u: HasSchedule, names: readonly string[]): string {
  return Object.entries(scheduleOf(u))
    .filter(([, p]) => p && (p.mode !== "office" || p.half))
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([d, p]) => `${names[Number(d)]}: ${p!.mode === "off" ? "off" : `${p!.mode}${p!.half ? (p!.pm ? ", afternoon half" : ", morning half") : ""}`}`)
    .join(" · ");
}

/** Minutes after the normal start that this person's day starts (afternoon half days start halfway through). */
export function startShift(u: HasSchedule, date: string, dayHours: number) {
  const p = planFor(u, date);
  return p.half && p.pm ? Math.round((dayHours * 60) / 2) : 0;
}
