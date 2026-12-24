"use client";

import { useState } from "react";
import type { CardId } from "@/lib/prefs";
import { usePrefs } from "./Prefs";
import { SplitText } from "./motion";
import { Avatar } from "./Brand";

import { HOME_TABS as TABS, type TabId } from "@/lib/homeTabs";
const groupOf = (id: CardId): TabId | "pinned" => TABS.find((t) => (t.cards as readonly CardId[]).includes(id))?.id ?? "pinned";

function rememberTab(t: TabId) {
  document.cookie = `home-tab=${t}; path=/; max-age=31536000; samesite=lax`;
}

type Working = { id: number; name: string; photo: string | null };

/** Faces of everyone else punched in right now. */
function AlsoWorking({ people, onMore }: { people: Working[]; onMore: () => void }) {
  if (!people.length) return null;
  return (
    <section className="also" aria-label="Also working">
      <div className="also-head"><h2>Also working <span className="num">({people.length})</span></h2><button type="button" onClick={onMore}>See more</button></div>
      <ul>
        {people.map((p) => <li key={p.id}><Avatar name={p.name} photo={p.photo} /><small>{p.name.split(" ")[0]}</small></li>)}
      </ul>
    </section>
  );
}

/** Lays out the home cards in the person's chosen columns and order, live. On phones: punch first, then tabs. */
export function HomeGrid({ cards, initialTab = "today", working = [] }: { cards: Partial<Record<CardId, React.ReactNode>>; initialTab?: TabId; working?: Working[] }) {
  const { prefs } = usePrefs();
  const [tab, setTab] = useState<TabId>(initialTab);
  // Remembered in a cookie so the server opens Home on the same tab next time (no flash).
  const pick = (t: TabId) => { setTab(t); rememberTab(t); };
  const showBoard = () => {
    pick("team");
    setTimeout(() => document.querySelector('[data-card="inToday"]')?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const shown = (id: CardId) => !prefs.hidden.includes(id) && cards[id];
  const col = (ids: CardId[]) => ids.filter(shown).map((id) => <div key={id} className="home-card" data-card={id} data-group={groupOf(id)}>{cards[id]}{id === "punch" && shown("inToday") ? <AlsoWorking people={working} onMore={showBoard} /> : null}</div>);
  const left = col(prefs.left);
  const right = col(prefs.right);
  const tabs = TABS.filter((t) => t.cards.some((id) => shown(id)));
  return (
    <div className={"dash2" + (!left.length || !right.length ? " one-col" : "")} data-tab={tab}>
      {tabs.length > 1 ? (
        <nav className="seg home-tabs" aria-label="Home sections">
          {tabs.map((t) => (
            <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => pick(t.id)}>{t.label}</button>
          ))}
        </nav>
      ) : null}
      {left.length ? <div className="col">{left}</div> : null}
      {right.length ? <div className="col">{right}</div> : null}
    </div>
  );
}

/** "Good morning, <nickname or first name>." */
export function Greeting({ part, firstName }: { part: string; firstName: string }) {
  const { prefs } = usePrefs();
  return <SplitText text={`${part}, ${prefs.nickname || firstName}.`} />;
}
