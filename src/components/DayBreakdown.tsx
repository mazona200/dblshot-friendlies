import type { Holiday } from "@/db/schema";
import { addDays, fmtDate, fmtDays, isWorkingDay } from "@/lib/time";

/** Every date in a request and whether it counts: "Sun 23 Nov · 1 day", "Fri 28 Nov · weekend". */
export function DayBreakdown({ start, end, half, rules, companyWeekend }: { start: string; end: string; half: boolean; rules: { weekend: number[]; holidays: Holiday[] }; companyWeekend?: number[] }) {
  // `rules` includes the person's own days off; the company weekend tells those apart from a real weekend.
  const realWeekend = (d: string) => !isWorkingDay(d, { weekend: companyWeekend ?? rules.weekend, holidays: [] });
  const rows: { d: string; counts: number; why: string }[] = [];
  for (let d = start; d <= end && rows.length < 130; d = addDays(d, 1)) {
    const hol = rules.holidays.find((h) => h.date === d);
    if (hol) rows.push({ d, counts: 0, why: hol.name ? `Holiday · ${hol.name}` : "Public holiday" });
    else if (!isWorkingDay(d, rules)) rows.push({ d, counts: 0, why: realWeekend(d) ? "Weekend" : "Day off (work week)" });
    else rows.push({ d, counts: half && start === end ? 0.5 : 1, why: half && start === end ? "Half day" : "Working day" });
  }
  const total = rows.reduce((a, r) => a + r.counts, 0);
  if (rows.length <= 1 && !half) return null;
  return (
    <details className="daybreak">
      <summary>Day by day · {fmtDays(total)} counted of {rows.length} {rows.length === 1 ? "date" : "dates"}</summary>
      <table>
        <tbody>
          {rows.map((r) => (
            <tr key={r.d} className={r.counts ? "" : "no"}>
              <td>{fmtDate(r.d, { weekday: "long", year: "numeric" })}</td>
              <td>{r.why}</td>
              <td>{r.counts ? fmtDays(r.counts) : "Not counted"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
