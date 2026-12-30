"use client";

import { useEffect, useRef, useState } from "react";
import { ACCENTS, BACKGROUNDS, CARDS, DENSITIES, MOTIONS, RADII, TEXT_SIZES, THEMES, type CardId } from "@/lib/prefs";
import { usePrefs } from "./Prefs";

/** One setting with a few choices, all the same width. */
function Seg<K extends string>({ label, options, value, onChange, sample }: { label: string; options: Record<K, string>; value: K; onChange: (v: K) => void; sample?: "text" }) {
  const keys = Object.keys(options) as K[];
  return (
    <div className="cz-row">
      <span className="cz-name">{label}{sample ? <b>{options[value]}</b> : null}</span>
      <div className="cz-choices" data-sample={sample} role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${keys.length}, minmax(0, 1fr))` }}>
        {keys.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} aria-label={options[k]} data-v={k} onClick={() => onChange(k)}>{sample ? "Aa" : options[k]}</button>
        ))}
      </div>
    </div>
  );
}

/** Opens the "Make it yours" panel. */
export function CustomizeButton({ className = "btn sm" }: { className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClick = (e: MouseEvent) => { if (e.target === d) d.close(); };
    d.addEventListener("click", onClick);
    return () => d.removeEventListener("click", onClick);
  }, []);
  return (
    <>
      <button type="button" className={className} onClick={() => ref.current?.showModal()}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /><circle cx="16" cy="6" r="2" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="10" cy="12" r="2" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="18" cy="18" r="2" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        Customize
      </button>
      <dialog ref={ref} className="sheet cz" aria-label="Customize Friendlies">
        <div className="sheet-grip" aria-hidden="true" />
        <CustomizePanel close={() => ref.current?.close()} />
      </dialog>
    </>
  );
}

function CustomizePanel({ close }: { close: () => void }) {
  const { prefs, reset } = usePrefs();
  const [tab, setTab] = useState<"look" | "cards">("look");
  const body = useRef<HTMLDivElement>(null);
  const open = (t: typeof tab) => { setTab(t); if (body.current) body.current.scrollTop = 0; };
  const hidden = prefs.hidden.length;
  return (
    <div className="cz-panel">
      <header className="cz-top">
        <h2>Make it yours</h2>
        <button type="button" className="sheet-close" onClick={close} aria-label="Close">×</button>
        <div className="reads-tabs" role="group" aria-label="What to change">
          <button type="button" aria-pressed={tab === "look"} onClick={() => open("look")}>Look</button>
          <button type="button" aria-pressed={tab === "cards"} onClick={() => open("cards")}>Home cards{hidden ? <small> {hidden} off</small> : null}</button>
        </div>
      </header>
      <div className="cz-scroll" ref={body}>{tab === "look" ? <Look /> : <HomeCards scroller={body} />}</div>
      <footer className="cz-foot">
        <button type="button" className="btn sm" onClick={() => { if (confirm("Put the look, your nickname, the home cards and your alerts back to default?")) reset(); }}>Reset all</button>
        <span className="muted">Saves as you go</span>
        <button type="button" className="btn ok sm" onClick={close}>Done</button>
      </footer>
    </div>
  );
}

function Look() {
  const { prefs, update } = usePrefs();
  return (
    <>
      <label className="cz-row"><span className="cz-name">What should we call you?</span>
        <input type="text" maxLength={30} value={prefs.nickname} placeholder="Your first name" onChange={(e) => update({ nickname: e.target.value })} /></label>

      <div className="cz-row">
        <span className="cz-name">Theme</span>
        <div className="cz-tiles three" role="radiogroup" aria-label="Theme">
          {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={prefs.theme === k} onClick={() => update({ theme: k })}>
              <span className="cz-screen" data-screen={k} aria-hidden="true"><i /><i /><i /></span>{k === "auto" ? "Like device" : THEMES[k]}
            </button>
          ))}
        </div>
      </div>

      <div className="cz-row">
        <span className="cz-name">Colour<b>{ACCENTS[prefs.accent].label}</b></span>
        <div className="cz-colours" role="radiogroup" aria-label="Colour">
          {(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={prefs.accent === k} aria-label={ACCENTS[k].label} title={ACCENTS[k].label} style={{ "--sw": ACCENTS[k].color } as React.CSSProperties} onClick={() => update({ accent: k })} />
          ))}
        </div>
      </div>

      <div className="cz-row">
        <span className="cz-name">Background<b>{BACKGROUNDS[prefs.bg]}</b></span>
        <div className="cz-tiles five" role="radiogroup" aria-label="Background">
          {(Object.keys(BACKGROUNDS) as (keyof typeof BACKGROUNDS)[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={prefs.bg === k} aria-label={BACKGROUNDS[k]} title={BACKGROUNDS[k]} className="cz-bg" data-bgprev={k} onClick={() => update({ bg: k })}>
              <span className="cz-bg-prev" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      <Seg label="Text size" sample="text" options={TEXT_SIZES} value={prefs.text} onChange={(v) => update({ text: v })} />
      <Seg label="Spacing" options={DENSITIES} value={prefs.density} onChange={(v) => update({ density: v })} />
      <Seg label="Corners" options={RADII} value={prefs.radius} onChange={(v) => update({ radius: v })} />
      <Seg label="Animations" options={MOTIONS} value={prefs.motion} onChange={(v) => update({ motion: v })} />
    </>
  );
}

const RIGHT = "right-column";
type Entry = CardId | typeof RIGHT;
type Drag = { from: number; to: number; dy: number; h: number };

/**
 * The Home cards as one list: left column, a divider, right column. Drag a card by its handle (or focus the
 * handle and use the arrow keys); passing the divider moves it to the other column. Nothing moves in the
 * page until the finger lifts, so a touch drag is never cut off.
 */
function HomeCards({ scroller }: { scroller: React.RefObject<HTMLDivElement | null> }) {
  const { prefs, update } = usePrefs();
  const [drag, setDrag] = useState<Drag | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  const entries: Entry[] = [...prefs.left, RIGHT, ...prefs.right];

  const place = (from: number, to: number) => {
    if (to < 0 || to >= entries.length || from === to) return;
    const next = [...entries];
    next.splice(to, 0, ...next.splice(from, 1));
    const cut = next.indexOf(RIGHT);
    update({ left: next.slice(0, cut) as CardId[], right: next.slice(cut + 1) as CardId[] });
  };

  const start = (e: React.PointerEvent, from: number) => {
    const box = scroller.current;
    if (e.button !== 0 || !e.isPrimary || !list.current || !box || stop.current) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    const rows = ([...list.current.children] as HTMLElement[]).map((r) => ({ top: r.offsetTop, h: r.offsetHeight }));
    const gap = rows.length > 1 ? rows[1].top - rows[0].top - rows[0].h : 0;
    const me = rows[from], y0 = e.clientY, s0 = box.scrollTop, id = e.pointerId;
    let y = y0, to = from, frame = 0;
    const step = () => {
      // Near the top or bottom edge, keep scrolling so a card can go the whole way in one drag.
      const r = box.getBoundingClientRect();
      const push = y < r.top + 44 ? y - r.top - 44 : y > r.bottom - 44 ? y - r.bottom + 44 : 0;
      if (push) box.scrollTop += Math.max(-10, Math.min(10, push / 4));
      const last = rows[rows.length - 1];
      const dy = Math.max(-me.top, Math.min(last.top + last.h - me.top - me.h, y - y0 + box.scrollTop - s0));
      const mid = me.top + me.h / 2 + dy;
      to = from;
      for (let i = 0; i < rows.length; i++) {
        const m = rows[i].top + rows[i].h / 2;
        if (i < from && mid <= m) { to = i; break; }
        if (i > from && mid >= m) to = i;
      }
      setDrag({ from, to, dy, h: me.h + gap });
      frame = requestAnimationFrame(step);
    };
    const move = (ev: PointerEvent) => { if (ev.pointerId === id) y = ev.clientY; };
    const end = (ev?: Event) => {
      if (ev instanceof PointerEvent && ev.pointerId !== id) return;
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      stop.current = null;
      setDrag(null);
      if (ev?.type === "pointerup") place(from, to);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
    stop.current = () => end();
    frame = requestAnimationFrame(step);
  };

  const shift = (i: number) => {
    if (!drag) return undefined;
    if (i === drag.from) return `translateY(${drag.dy}px)`;
    if (i > drag.from && i <= drag.to) return `translateY(${-drag.h}px)`;
    if (i < drag.from && i >= drag.to) return `translateY(${drag.h}px)`;
    return "translateY(0)";
  };
  const toggle = (id: CardId) => update({ hidden: prefs.hidden.includes(id) ? prefs.hidden.filter((x) => x !== id) : [...prefs.hidden, id] });

  return (
    <>
      <p className="hint">Drag a card to move it, or switch it off. On a phone, the left column comes first.</p>
      <span className="cz-name">Left column</span>
      <ul className={"cz-list" + (drag ? " dragging" : "")} ref={list}>
        {entries.map((id, i) => id === RIGHT ? (
          <li key={id} className="cz-divider" style={{ transform: shift(i) }}><span className="cz-name">Right column</span></li>
        ) : (
          <li key={id} className={"cz-card" + (prefs.hidden.includes(id) ? " off" : "") + (drag?.from === i ? " held" : "")} style={{ transform: shift(i) }}>
            <button type="button" className="cz-grip" aria-label={`Move ${CARDS[id]}. Use the up and down arrow keys.`} onPointerDown={(e) => start(e, i)}
              onKeyDown={(e) => { const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (d && !drag) { e.preventDefault(); const el = e.currentTarget; place(i, i + d); requestAnimationFrame(() => { el.focus(); el.scrollIntoView({ block: "nearest" }); }); } }}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><circle cx="9" cy="6" r="1.7" /><circle cx="15" cy="6" r="1.7" /><circle cx="9" cy="12" r="1.7" /><circle cx="15" cy="12" r="1.7" /><circle cx="9" cy="18" r="1.7" /><circle cx="15" cy="18" r="1.7" /></svg>
            </button>
            <label><span>{CARDS[id]}</span><input type="checkbox" role="switch" className="cz-switch" checked={!prefs.hidden.includes(id)} onChange={() => toggle(id)} /></label>
          </li>
        ))}
      </ul>
      <label className="switch-row"><span className="switch-text"><strong>Prayer times on Home</strong><span className="hint">Shown next to the weather.</span></span>
        <input type="checkbox" role="switch" className="switch" checked={prefs.showPrayer} onChange={() => update({ showPrayer: !prefs.showPrayer })} /></label>
    </>
  );
}
