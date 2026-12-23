"use client";
import { useState } from "react";
import { DESK_TABS, type DeskTab } from "@/lib/desk-shared";

const LABEL: Record<DeskTab, string> = { letters: "Letters", handbook: "Handbook", equipment: "Equipment", dates: "End dates" };

/** The HR desk's tabs (only the ones given a panel). They're all already on the page, so switching is instant; the address keeps the open tab. */
export function DeskTabs({ initial, counts, panels }: { initial: DeskTab; counts: Partial<Record<DeskTab, number>>; panels: Partial<Record<DeskTab, React.ReactNode>> }) {
  const [tab, setTab] = useState(initial);
  const tabs = DESK_TABS.filter((t) => panels[t]);
  const open = (t: DeskTab) => {
    setTab(t);
    window.history.replaceState(null, "", `/desk?tab=${t}`);
  };
  return (
    <>
      <div className="reads-tabs desk-tabs" role="group" aria-label="HR desk sections">
        {tabs.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => open(t)}>
            {LABEL[t]}{counts[t] ? <span className="count" aria-label={`${counts[t]} to look at`}>{counts[t]}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((t) => <div key={t} className="stack-lg desk-panel" hidden={tab !== t}>{panels[t]}</div>)}
    </>
  );
}

/** A remove button that asks first. */
export function ConfirmButton({ children, ask }: { children: React.ReactNode; ask: string }) {
  return <button type="submit" className="btn sm" onClick={(e) => { if (!confirm(ask)) e.preventDefault(); }}>{children}</button>;
}
