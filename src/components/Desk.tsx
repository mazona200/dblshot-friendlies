"use client";
import { useState } from "react";
import { DESK_TABS, type DeskTab } from "@/lib/desk-shared";

const LABEL: Record<DeskTab, string> = { letters: "Letters", handbook: "Handbook", equipment: "Equipment" };

/** The HR desk's tabs. All three are already on the page, so switching is instant; the address keeps the open tab. */
export function DeskTabs({ initial, waiting, panels }: { initial: DeskTab; waiting: number; panels: Record<DeskTab, React.ReactNode> }) {
  const [tab, setTab] = useState(initial);
  const open = (t: DeskTab) => {
    setTab(t);
    window.history.replaceState(null, "", `/desk?tab=${t}`);
  };
  return (
    <>
      <div className="reads-tabs desk-tabs" role="group" aria-label="HR desk sections">
        {DESK_TABS.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => open(t)}>
            {LABEL[t]}{t === "letters" && waiting ? <span className="count" aria-label={`${waiting} waiting`}>{waiting}</span> : null}
          </button>
        ))}
      </div>
      {DESK_TABS.map((t) => <div key={t} className="stack-lg desk-panel" hidden={tab !== t}>{panels[t]}</div>)}
    </>
  );
}

/** A remove button that asks first. */
export function ConfirmButton({ children, ask }: { children: React.ReactNode; ask: string }) {
  return <button type="submit" className="btn sm" onClick={(e) => { if (!confirm(ask)) e.preventDefault(); }}>{children}</button>;
}
