"use client";

import { useState } from "react";

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

/**
 * Hour, minute and an AM/PM switch, so the time reads the same on every phone
 * (some show the native time box in 24-hour only). Posts "HH:MM" (24-hour) under `name`,
 * or "" when no hour is picked.
 */
export function TimeInput({ name, label, required, period: startPeriod = "AM", compact, defaultValue }: {
  name: string;
  label: string;
  required?: boolean;
  period?: "AM" | "PM";
  compact?: boolean;
  /** "HH:MM", 24-hour */
  defaultValue?: string;
}) {
  const start = defaultValue && /^\d{2}:\d{2}$/.test(defaultValue) ? defaultValue.split(":").map(Number) : null;
  const [hour, setHour] = useState(start ? String(start[0] % 12 || 12) : "");
  const [minute, setMinute] = useState(start ? String(start[1]).padStart(2, "0") : "00");
  const [period, setPeriod] = useState<"AM" | "PM">(start ? (start[0] >= 12 ? "PM" : "AM") : startPeriod);
  const h = Number(hour);
  const value = hour ? `${String((h % 12) + (period === "PM" ? 12 : 0)).padStart(2, "0")}:${minute}` : "";

  return (
    <span className={compact ? "time-in compact" : "time-in"} role="group" aria-label={label}>
      <input type="hidden" name={name} value={value} />
      <select value={hour} onChange={(e) => setHour(e.target.value)} required={required} aria-label={`${label}: hour`}>
        <option value="" disabled={required}>Hour</option>
        {HOURS.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      <b aria-hidden="true">:</b>
      <select value={minute} onChange={(e) => setMinute(e.target.value)} aria-label={`${label}: minute`}>
        {MINUTES.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <span className="time-ampm">
        {(["AM", "PM"] as const).map((p) => (
          <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)}>{p}</button>
        ))}
      </span>
    </span>
  );
}
