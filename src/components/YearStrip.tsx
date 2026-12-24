"use client";

import { useEffect, useRef, useState } from "react";
import { addDays, fmtDate, fmtN, toT } from "@/lib/time";

export type Tone = "off" | "wfh" | "wait" | "hours" | "holiday";
/** One request (or holiday) on one day. `size` is 1, 0.5 for a half day, or 0 when it's only hours. */
export type Mark = { date: string; tone: Tone; size: number; title: string; amount: string; from: string; to: string; status: string };

const TONES: Record<Tone, string> = { off: "Time off", wfh: "Work from home", wait: "Waiting", hours: "Late or early", holiday: "Public holiday" };
const ORDER = Object.keys(TONES) as Tone[];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const short = (d: string) => fmtDate(d, { weekday: undefined, year: undefined });
const dayWord = (n: number) => `${fmtN(n)} ${n === 1 ? "day" : "days"}`;

type Tip = { key: string; x: number; y: number; w: number };

/** The year at a glance: a dot per day, coloured by what the person has on it. Hover, focus or tap for the details. */
export function YearStrip({ marks, weekend, today, name }: { marks: Mark[]; weekend: number[]; today: string; name: string }) {
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const years = marks.map((m) => Number(m.date.slice(0, 4)));
  const min = Math.min(thisYear, ...years), max = Math.max(thisYear, ...years);

  // On a phone the months sit in a row you swipe: start at the current one.
  useEffect(() => {
    const el = strip.current;
    const now = el?.children[Number(today.slice(5, 7)) - 1] as HTMLElement | undefined;
    if (el && now) el.scrollLeft = year === thisYear ? now.offsetLeft - el.offsetLeft : 0;
  }, [year, thisYear, today]);
  useEffect(() => {
    if (!tip) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as Element).closest?.(".ys-hit")) setTip(null);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, [tip]);

  const inYear = marks.filter((m) => m.date.startsWith(`${year}-`));
  const byDay = new Map<string, Mark[]>();
  for (const m of inYear) byDay.set(m.date, [...(byDay.get(m.date) ?? []), m]);
  for (const l of byDay.values()) l.sort((a, b) => b.size - a.size);
  const total = (list: Mark[], tone: Tone) => list.filter((m) => m.tone === tone).reduce((a, m) => a + (tone === "hours" ? 1 : m.size), 0);
  const away = (list: Mark[]) => list.filter((m) => m.tone !== "holiday").reduce((a, m) => a + m.size, 0);

  const show = (key: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    if (!box.current) return;
    const a = e.currentTarget.getBoundingClientRect(), b = box.current.getBoundingClientRect();
    setTip({ key, x: a.left - b.left + a.width / 2, y: a.top - b.top, w: b.width });
  };
  const hit = (key: string) => ({ onPointerEnter: show(key), onFocus: show(key), onClick: show(key), onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setTip(null); }, onBlur: () => setTip(null) });

  const half = tip ? Math.min(145, tip.w / 2) : 0;
  const left = tip ? Math.max(half, Math.min(tip.w - half, tip.x)) : 0;
  const tipMonth = tip?.key.length === 7 ? inYear.filter((m) => m.date.startsWith(tip.key)) : null;

  return (
    <section className="ys card block" aria-label={`${name}'s ${year}`}>
      <div className="ys-top">
        <ul className="ys-legend">
          {ORDER.map((t) => <li key={t}><i className="ys-dot" data-tone={t} aria-hidden="true" />{TONES[t]}<b>{fmtN(total(inYear, t))}</b></li>)}
        </ul>
        <div className="ys-year">
          <button type="button" className="btn sm" onClick={() => { setTip(null); setYear(year - 1); }} disabled={year <= min} aria-label="Previous year">‹</button>
          <b aria-live="polite">{year}</b>
          <button type="button" className="btn sm" onClick={() => { setTip(null); setYear(year + 1); }} disabled={year >= max} aria-label="Next year">›</button>
        </div>
      </div>
      <div className="ys-box" ref={box}>
        <div className="ys-months" ref={strip} onScroll={() => setTip(null)}>
          {MONTHS.map((label, i) => {
            const key = `${year}-${String(i + 1).padStart(2, "0")}`;
            const first = `${key}-01`;
            const count = new Date(Date.UTC(year, i + 1, 0)).getUTCDate();
            const mine = inYear.filter((m) => m.date.startsWith(key));
            const n = away(mine);
            return (
              <div key={key} className="ys-month">
                <div className="ys-name">
                  <span>{label}</span>
                  {mine.length ? <button type="button" className="ys-count ys-hit" aria-label={`${label}: ${dayWord(n)}. Show the details`} {...hit(key)}>{dayWord(n)}</button> : <span className="ys-none">0</span>}
                </div>
                <div className="ys-grid">
                  {LETTERS.map((l, j) => <span key={j} className="ys-wd" aria-hidden="true">{l}</span>)}
                  {Array.from({ length: count }, (_, d) => {
                    const date = addDays(first, d);
                    const wd = new Date(toT(date)).getUTCDay();
                    const list = byDay.get(date);
                    const style = d === 0 ? { gridColumnStart: wd + 1 } : undefined;
                    const isToday = date === today ? " is-now" : "";
                    if (!list) return <span key={date} style={style} className={"ys-cell" + isToday} aria-hidden="true"><i className={"ys-dot" + (weekend.includes(wd) ? " wkd" : "")} /></span>;
                    return (
                      <button type="button" key={date} style={style} className={"ys-cell ys-hit" + isToday} aria-label={`${short(date)}: ${list.map((m) => `${m.title}, ${m.status}`).join("; ")}`} {...hit(date)}>
                        <i className={"ys-dot" + (list[0].size === 0.5 ? " half" : "")} data-tone={list[0].tone} />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
        {tip ? (
          <div className="ys-tip" role="tooltip" style={{ left, top: tip.y, "--arrow": `${tip.x - left}px` } as React.CSSProperties}>
            {tipMonth ? (
              <>
                <b className="ys-tip-h">{MONTHS[Number(tip.key.slice(5)) - 1]}</b>
                <ul>{ORDER.filter((t) => tipMonth.some((m) => m.tone === t)).map((t) => <li key={t}><i className="ys-dot" data-tone={t} />{TONES[t]}<b>{t === "hours" ? `${total(tipMonth, t)}×` : dayWord(total(tipMonth, t))}</b></li>)}</ul>
              </>
            ) : (byDay.get(tip.key) ?? []).map((m, i) => (
              <div key={i}>
                <b className="ys-tip-h">{m.title}</b>
                <div className="ys-tip-b">
                  <strong>{m.amount}</strong>
                  {m.from === m.to ? <span><small>On</small>{short(m.from)}</span> : <><span><small>From</small>{short(m.from)}</span><span><small>To</small>{short(m.to)}</span></>}
                  <span><small>Status</small>{m.status}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
