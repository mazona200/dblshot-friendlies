"use client";

import { useEffect, useRef } from "react";
import { ACCENTS, BACKGROUNDS, CARDS, DENSITIES, MOTIONS, RADII, TEXT_SIZES, THEMES, type CardId, type Prefs } from "@/lib/prefs";
import { usePrefs } from "./Prefs";
import { SplitText } from "./motion";

function Seg<K extends string>({ label, options, value, onChange }: { label: string; options: Record<K, string>; value: K; onChange: (v: K) => void }) {
  return (
    <fieldset className="cz-field">
      <legend>{label}</legend>
      <div className="cz-seg" role="radiogroup" aria-label={label}>
        {(Object.keys(options) as K[]).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={value === k} className="cz-opt" onClick={() => onChange(k)}>{options[k]}</button>
        ))}
      </div>
    </fieldset>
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
        <button type="button" className="sheet-close" onClick={() => ref.current?.close()} aria-label="Close">×</button>
        <CustomizePanel />
      </dialog>
    </>
  );
}

function CustomizePanel() {
  const { prefs, update, reset } = usePrefs();

  const move = (id: CardId, dir: -1 | 1) => {
    const side = prefs.left.includes(id) ? "left" : "right";
    const list = [...prefs[side]];
    const i = list.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    update({ [side]: list } as Partial<Prefs>);
  };
  const swapSide = (id: CardId) => {
    if (prefs.left.includes(id)) update({ left: prefs.left.filter((x) => x !== id), right: [id, ...prefs.right] });
    else update({ right: prefs.right.filter((x) => x !== id), left: [...prefs.left, id] });
  };
  const toggle = (id: CardId) => update({ hidden: prefs.hidden.includes(id) ? prefs.hidden.filter((x) => x !== id) : [...prefs.hidden, id] });

  const cardList = (side: "left" | "right", title: string) => (
    <div className="cz-col">
      <span className="cz-col-title">{title}</span>
      <ul className="cz-cards">
        {prefs[side].map((id, i) => {
          const off = prefs.hidden.includes(id);
          return (
            <li key={id} className={off ? "off" : ""}>
              <span className="cz-card-name">{CARDS[id]}</span>
              <span className="cz-card-btns">
                <button type="button" onClick={() => move(id, -1)} disabled={i === 0} aria-label={`Move ${CARDS[id]} up`}>↑</button>
                <button type="button" onClick={() => move(id, 1)} disabled={i === prefs[side].length - 1} aria-label={`Move ${CARDS[id]} down`}>↓</button>
                <button type="button" onClick={() => swapSide(id)} aria-label={`Move ${CARDS[id]} to the other column`}>{side === "left" ? "→" : "←"}</button>
                <button type="button" onClick={() => toggle(id)} aria-pressed={!off} aria-label={off ? `Show ${CARDS[id]}` : `Hide ${CARDS[id]}`} className="cz-eye">{off ? "Show" : "Hide"}</button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <div className="cz-body">
      <div className="cz-head">
        <span className="label">Personal</span>
        <SplitText as="h2" text="Make it yours" />
      </div>

      <label className="field cz-field"><span>What should we call you?</span>
        <input type="text" maxLength={30} value={prefs.nickname} placeholder="Your first name" onChange={(e) => update({ nickname: e.target.value })} /></label>

      <Seg label="Theme" options={THEMES} value={prefs.theme} onChange={(v) => update({ theme: v })} />

      <fieldset className="cz-field">
        <legend>Accent colour</legend>
        <div className="cz-swatches" role="radiogroup" aria-label="Accent colour">
          {(Object.keys(ACCENTS) as (keyof typeof ACCENTS)[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={prefs.accent === k} className="cz-swatch" style={{ "--sw": ACCENTS[k].color } as React.CSSProperties} onClick={() => update({ accent: k })}>
              <span aria-hidden="true" />{ACCENTS[k].label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="cz-field">
        <legend>Background</legend>
        <div className="cz-bgs" role="radiogroup" aria-label="Background">
          {(Object.keys(BACKGROUNDS) as (keyof typeof BACKGROUNDS)[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={prefs.bg === k} className="cz-bg" data-bgprev={k} onClick={() => update({ bg: k })}>
              <span className="cz-bg-prev" aria-hidden="true" />{BACKGROUNDS[k]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="cz-grid">
        <Seg label="Text size" options={TEXT_SIZES} value={prefs.text} onChange={(v) => update({ text: v })} />
        <Seg label="Spacing" options={DENSITIES} value={prefs.density} onChange={(v) => update({ density: v })} />
        <Seg label="Corners" options={RADII} value={prefs.radius} onChange={(v) => update({ radius: v })} />
        <Seg label="Animations" options={MOTIONS} value={prefs.motion} onChange={(v) => update({ motion: v })} />
      </div>

      <fieldset className="cz-field">
        <legend>Home page cards</legend>
        <p className="hint">Reorder, move between columns or hide. On a phone the left column comes first.</p>
        <div className="cz-cols">
          {cardList("left", "Left column")}
          {cardList("right", "Right column")}
        </div>
      </fieldset>

      <div><button type="button" className="btn sm" onClick={reset}>Reset everything to default</button></div>
    </div>
  );
}
