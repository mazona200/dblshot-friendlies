"use client";

import { useState } from "react";
import { addDays, fmtDate, fmtMonth, isWorkingDay, monthBounds, shiftMonth, toT, WEEKDAYS, type DayRules } from "@/lib/time";

/** A month to tap days on, one by one. Days off can't be picked, and neither can days HR has to log. */
export function DayPicker({ picked, onToggle, rules, today }: { picked: string[]; onToggle: (d: string) => void; rules: DayRules; today: string }) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const first = addDays(today, -60), last = addDays(today, 365);
  const { from, to } = monthBounds(month);
  const cells: (string | null)[] = Array.from({ length: new Date(toT(from)).getUTCDay() }, () => null);
  for (let d = from; d <= to; d = addDays(d, 1)) cells.push(d);
  return (
    <div className="pick-cal" role="group" aria-label="Pick your days">
      <div className="pick-head">
        <button type="button" aria-label="Previous month" disabled={from <= first} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
        <strong aria-live="polite">{fmtMonth(month)}</strong>
        <button type="button" aria-label="Next month" disabled={to >= last} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
      </div>
      <div className="pick-grid">
        {WEEKDAYS.map((w) => <small key={w} aria-hidden="true">{w}</small>)}
        {cells.map((d, i) => d ? (
          <button key={d} type="button" className={d === today ? "now" : undefined} aria-label={fmtDate(d)} aria-pressed={picked.includes(d)}
            disabled={d < first || d > last || !isWorkingDay(d, rules)} onClick={() => onToggle(d)}>{Number(d.slice(8))}</button>
        ) : <span key={`x${i}`} />)}
      </div>
    </div>
  );
}
