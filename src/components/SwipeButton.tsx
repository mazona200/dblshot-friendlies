"use client";

import { useRef, useState } from "react";

/**
 * Slide the knob to the end to punch. A mouse click, the keyboard and the app-icon shortcut work too.
 * A finger tap only asks to swipe, and a second tap goes ahead (so screen readers aren't locked out).
 */
export function SwipeButton({ label, busyLabel, mode, busy, onDone }: { label: string; busyLabel: string; mode: "in" | "out"; busy: boolean; onDone: () => void }) {
  const [pos, setPos] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hint, setHint] = useState(false);
  const drag = useRef({ x: 0, room: 1, moved: false, touch: false, tapped: 0 });

  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (busy) return;
    const w = e.currentTarget.clientWidth;
    drag.current = { ...drag.current, x: e.clientX, room: Math.max(1, w - 72), moved: false, touch: e.pointerType !== "mouse" };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const move = (e: React.PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) > 6) drag.current.moved = true;
    setPos(Math.min(1, Math.max(0, dx / drag.current.room)));
  };
  const end = (e: React.PointerEvent) => {
    if (!dragging) return;
    setDragging(false);
    setPos(0);
    if (e.type === "pointerup" && drag.current.moved && pos > 0.7) { setHint(false); onDone(); }
  };
  const click = (e: React.MouseEvent) => {
    const d = drag.current;
    if (e.detail > 0) {
      if (d.moved) return; // the drag already decided
      if (d.touch && e.timeStamp - d.tapped > 4000) { d.tapped = e.timeStamp; setHint(true); return; }
    }
    setHint(false);
    onDone();
  };

  return (
    <button
      type="button"
      className="swipe"
      data-mode={mode}
      data-drag={dragging || undefined}
      disabled={busy}
      style={{ "--p": busy ? 1 : pos } as React.CSSProperties}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onClick={click}
    >
      <span className="swipe-knob" aria-hidden="true">
        <svg viewBox="0 0 40 24" width="34" height="20"><path d="m6 5 7 7-7 7" /><path d="m16 5 7 7-7 7" /><path d="m26 5 7 7-7 7" /></svg>
      </span>
      <span className="swipe-label" aria-live="polite">
        {busy ? busyLabel : hint ? "Swipe, or tap again" : <><span className="by-touch">Swipe to {label.toLowerCase()}</span><span className="by-mouse">{label}</span></>}
      </span>
    </button>
  );
}
