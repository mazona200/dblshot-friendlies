"use client";

import { useRef, useState } from "react";

type Row = { key: number; date: string; name: string };
let seq = 0;

/**
 * Public holidays as rows (date picker + name) instead of free text. It still sends the
 * same "YYYY-MM-DD Name" lines as before, so the server side is unchanged.
 */
export function HolidayEditor({ initial }: { initial: { date: string; name: string }[] }) {
  const [rows, setRows] = useState<Row[]>(() => initial.map((h) => ({ key: ++seq, ...h })));
  const box = useRef<HTMLDivElement>(null);
  // Adding or removing a row doesn't fire an input event, so tell the form something changed.
  const touched = () => queueMicrotask(() => box.current?.dispatchEvent(new Event("input", { bubbles: true })));
  const set = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const value = rows.filter((r) => r.date).map((r) => `${r.date}${r.name.trim() ? " " + r.name.trim().replace(/\s+/g, " ") : ""}`).join("\n");

  return (
    <div className="holidays" ref={box}>
      <input type="hidden" name="holidays" value={value} />
      {rows.length ? (
        <ul className="holiday-list">
          {rows.map((r, i) => (
            <li key={r.key} className="holiday-row">
              <input type="date" aria-label={`Holiday ${i + 1} date`} value={r.date} required onChange={(e) => set(r.key, { date: e.target.value })} />
              <input type="text" aria-label={`Holiday ${i + 1} name`} placeholder="Name (optional)" maxLength={60} value={r.name} onChange={(e) => set(r.key, { name: e.target.value })} />
              <button type="button" className="icon-btn" aria-label={`Remove ${r.name || r.date || "this holiday"}`} onClick={() => { setRows((rs) => rs.filter((x) => x.key !== r.key)); touched(); }}>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6 6.4 5Z" fill="currentColor" /></svg>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="hint">No public holidays yet.</p>}
      <button type="button" className="btn sm" onClick={() => { setRows((rs) => [...rs, { key: ++seq, date: "", name: "" }]); touched(); }}>Add holiday</button>
    </div>
  );
}
