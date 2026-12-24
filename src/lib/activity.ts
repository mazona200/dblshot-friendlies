import { PLACE_LABEL, type DayRow } from "./data";
import { cairoMinutes, cairoTime, fmtDate, fmtDuration, fmtHours } from "./time";

export type Activity = { key: string; kind: "in" | "out"; date: string; time: string; place: string | null; pill: { text: string; tone: "good" | "bad" | "plain" } | null; note: string | null };

/** Punches as a list of events, newest first. */
export function activityFrom(days: DayRow[], s: { workStart: string }): Activity[] {
  const [h, m] = s.workStart.split(":").map(Number);
  const out: Activity[] = [];
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    d.punches.forEach((p, i) => {
      const date = fmtDate(d.date, { year: "numeric" });
      const first = i === 0 && d.working;
      // A half day in the afternoon starts later, so "early" would mislead there.
      const early = first && !d.pm ? h * 60 + m - cairoMinutes(p.inAt) : 0;
      out.push({
        key: `${p.id}-in`, kind: "in", date, time: cairoTime(p.inAt), place: PLACE_LABEL[p.inPlace] ?? null,
        pill: !first ? null : d.late ? { text: "Late", tone: "bad" } : { text: d.lateExcused ? "Late approved" : "On time", tone: "good" },
        note: first && d.late ? `${fmtDuration(d.late)} late` : early > 0 ? `${fmtDuration(early)} early` : null,
      });
      if (p.outAt) out.push({ key: `${p.id}-out`, kind: "out", date, time: cairoTime(p.outAt), place: null, pill: { text: "Done", tone: "plain" }, note: `${fmtHours((p.outAt.getTime() - p.inAt.getTime()) / 60000)} worked` });
    });
  }
  return out.reverse();
}
