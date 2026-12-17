"use client";

import { createHuntItem, newHuntRound, toggleHuntItem } from "@/app/actions";
import { ActionForm, Submit } from "./forms";

type Item = { id: number; name: string; clue: string; points: number; round: number; active: boolean };

/** HR/admin: add hunt items, print stickers, re-hide, pause. */
export function HuntAdmin({ items }: { items: Item[] }) {
  return (
    <div className="card block">
      <div className="block-head"><h2>Run the office hunt</h2><span className="label">HR &amp; admins</span></div>
      <ActionForm action={createHuntItem} className="hunt-add" resetOnOk>
        <label className="field"><span>What is it?</span><input type="text" name="name" required maxLength={60} placeholder="e.g. Gold mug" /></label>
        <label className="field"><span>Clue</span><input type="text" name="clue" required maxLength={200} placeholder="e.g. Where the coffee smells strongest" /></label>
        <label className="field"><span>Points</span><input type="number" name="points" min={1} max={100} defaultValue={10} /></label>
        <div><Submit pendingText="Adding…">Add to hunt</Submit></div>
      </ActionForm>
      {items.length ? (
        <ul className="list">
          {items.map((it) => (
            <li key={it.id}>
              <div className="req-line">
                <b>{it.name}</b>
                <span className="muted">Round {it.round} · {it.points} pts</span>
                <span className={"pill end " + (it.active ? "s-approved" : "s-withdrawn")}>{it.active ? "In the hunt" : "Paused"}</span>
              </div>
              <p className="req-note">{it.clue}</p>
              <div className="row-wrap">
                <a className="btn sm" href={`/hunt/print?id=${it.id}`} target="_blank" rel="noreferrer">Print sticker</a>
                <ActionForm action={newHuntRound} className="row-wrap" inlineError>
                  <input type="hidden" name="id" value={it.id} />
                  <input type="text" name="clue" placeholder="New clue (optional)" maxLength={200} style={{ width: 220 }} />
                  <Submit className="btn sm" pendingText="Starting…">Hid it again</Submit>
                </ActionForm>
                <ActionForm action={toggleHuntItem} inlineError={false}>
                  <input type="hidden" name="id" value={it.id} />
                  <Submit className="btn sm" pendingText="…">{it.active ? "Pause" : "Resume"}</Submit>
                </ActionForm>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
