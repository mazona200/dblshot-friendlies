"use client";
import { useEffect, useRef, useState } from "react";
import { bookRoom, cancelRoom } from "@/app/room-actions";
import { freeGaps, ROOM_LENGTHS, ROOM_STEP } from "@/lib/room-shared";
import { cairoMinutes, clock12, fmtDuration } from "@/lib/time";
import { ActionForm, Submit } from "./forms";

type Day = { date: string; top: string; num: number; label: string; off: boolean };
type Booking = { id: number; date: string; startMin: number; endMin: number; title: string | null; who: string; mine: boolean };

export function MeetingRoom({ days, bookings, hours, minute, canCancelAll }: { days: Day[]; bookings: Booking[]; hours: { open: number; close: number }; minute: number; canCancelAll: boolean }) {
  const today = days[0].date;
  const [now, setNow] = useState(minute);
  const [picked, setPicked] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [length, setLength] = useState(60);
  const form = useRef<HTMLElement>(null);
  useEffect(() => {
    const id = setInterval(() => setNow(cairoMinutes(new Date())), 20_000);
    return () => clearInterval(id);
  }, []);

  const gapsOn = (d: string) => freeGaps(bookings.filter((b) => b.date === d), hours.open, hours.close, d === today ? now : 0);
  // Opens on today, or on the next day once today has no room left.
  const date = picked ?? (gapsOn(today).length || bookings.some((b) => b.date === today && b.endMin > now) ? today : days[1].date);
  const day = days.find((d) => d.date === date)!;
  const booked = bookings.filter((b) => b.date === date && (date !== today || b.endMin > now));
  const gaps = gapsOn(date);
  const rows = [...booked.map((b) => ({ at: b.startMin, b, g: null })), ...gaps.map((g) => ({ at: g.startMin, b: null, g }))].sort((x, y) => x.at - y.at);

  // The chosen time follows the day: if it isn't free any more, fall back to the first time that is.
  const starts = gaps.flatMap((g) => Array.from({ length: Math.floor((g.endMin - g.startMin) / ROOM_STEP) }, (_, i) => g.startMin + i * ROOM_STEP));
  const from = start !== null && starts.includes(start) ? start : starts[0];
  const gap = gaps.find((g) => from >= g.startMin && from < g.endMin);
  const fits = gap ? ROOM_LENGTHS.filter((l) => from + l <= gap.endMin) : [];
  const long = fits.includes(length) ? length : fits[fits.length - 1];

  const running = bookings.find((b) => b.date === today && b.startMin <= now && b.endMin > now);
  const next = bookings.filter((b) => b.date === today && b.startMin > now).sort((a, b) => a.startMin - b.startMin)[0];

  return (
    <>
      <section className={"room-now" + (running ? " busy" : "")} role="status">
        <span className="room-dot" aria-hidden="true" />
        <div>
          <b>{running ? `In use until ${clock12(running.endMin)}` : next ? `Free until ${clock12(next.startMin)}` : "Free for the rest of today"}</b>
          <span>{running ? `${running.mine ? "You" : running.who}${running.title ? ` · ${running.title}` : ""}` : next ? `Then ${next.mine ? "you" : next.who}` : "Nobody has booked it."}</span>
        </div>
      </section>

      <div className="room-days" role="group" aria-label="Pick a day">
        {days.map((d) => (
          <button key={d.date} type="button" aria-pressed={d.date === date} aria-label={d.label} className={d.off ? "off" : ""} onClick={() => { setPicked(d.date); setStart(null); }}>
            <small>{d.top}</small><b className="num">{d.num}</b>
            <i className={bookings.some((b) => b.date === d.date) ? "on" : ""} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="room-two">
        <section className="card block">
          <div className="block-head"><h2>{day.label}</h2>{day.off ? <span className="muted">Day off</span> : null}</div>
          {rows.length ? (
            <ul className="room-list">
              {rows.map(({ b, g }) => b ? (
                <li key={`b${b.id}`} className={"room-booked" + (b.mine ? " mine" : "")}>
                  <div>
                    <b>{clock12(b.startMin)} – {clock12(b.endMin)}</b>
                    <span dir="auto">{b.title ?? "Meeting"}</span>
                    <small>{b.mine ? "You" : b.who}</small>
                  </div>
                  {b.mine || canCancelAll ? (
                    <ActionForm action={cancelRoom} inlineError={false}>
                      <input type="hidden" name="id" value={b.id} />
                      <ConfirmButton ask={b === running ? "End this meeting and free the room now?" : `Cancel ${b.mine ? "your" : `${b.who}'s`} booking at ${clock12(b.startMin)}?`}>{b === running ? "End now" : "Cancel"}</ConfirmButton>
                    </ActionForm>
                  ) : null}
                </li>
              ) : g ? (
                <li key={`g${g.startMin}`}>
                  <button type="button" className={"room-free" + (gap === g ? " on" : "")} aria-pressed={gap === g} onClick={() => { setPicked(date); setStart(g.startMin); form.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }}>
                    <span><b>{clock12(g.startMin)} – {clock12(g.endMin)}</b><small>Free for {fmtDuration(g.endMin - g.startMin)}</small></span>
                    <span className="room-pick">Book</span>
                  </button>
                </li>
              ) : null)}
            </ul>
          ) : <div className="empty"><strong>Nothing left today</strong>Pick another day above.</div>}
        </section>

        <section ref={form} className="card block room-form">
          <h2>Book the room</h2>
          {gap ? (
            <ActionForm action={bookRoom} className="stack" resetOnOk>
              <input type="hidden" name="date" value={date} />
              <div className="room-time">
                <label className="field"><span>From</span>
                  <select name="start" value={from} onChange={(e) => { setPicked(date); setStart(Number(e.target.value)); }}>{starts.map((t) => <option key={t} value={t}>{clock12(t)}</option>)}</select>
                </label>
                <label className="field"><span>For</span>
                  <select name="length" value={long} onChange={(e) => setLength(Number(e.target.value))}>{fits.map((l) => <option key={l} value={l}>{fmtDuration(l)}</option>)}</select>
                </label>
              </div>
              <label className="field"><span>What for? <span className="opt">(optional, everyone can see it)</span></span><input type="text" name="title" dir="auto" maxLength={80} placeholder="e.g. Client call" /></label>
              <p className="room-sum">{day.label}, <b>{clock12(from)} to {clock12(from + long)}</b></p>
              <div><Submit pendingText="Booking…">Book the room</Submit></div>
            </ActionForm>
          ) : <p className="muted">No free time left on this day. Pick another one.</p>}
        </section>
      </div>
    </>
  );
}

/** A remove button that asks first. */
function ConfirmButton({ children, ask }: { children: React.ReactNode; ask: string }) {
  return <button type="submit" className="btn sm" onClick={(e) => { if (!confirm(ask)) e.preventDefault(); }}>{children}</button>;
}
