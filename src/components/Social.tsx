"use client";

import { useState } from "react";
import { closePoll, createPoll, deleteKudos, deletePoll, saveMyBirthday, sendKudos, votePoll } from "@/app/social-actions";
import { ActionForm, Submit } from "./forms";

const EMOJI = ["🙌", "🎉", "💪", "🚀", "❤️", "🧠", "☕", "🏆"];

/** Thank a teammate. */
export function KudosForm({ people, compact = false }: { people: { id: number; name: string }[]; compact?: boolean }) {
  const [emoji, setEmoji] = useState("🙌");
  return (
    <ActionForm action={sendKudos} className={"kudos-form" + (compact ? " compact" : "")} resetOnOk>
      <div className="grid2">
        <label className="field"><span>To</span>
          <select name="to" required defaultValue="">
            <option value="" disabled>Pick a teammate</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <div className="field"><span>Emoji</span>
          <div className="emoji-pick" role="radiogroup" aria-label="Emoji">
            {EMOJI.map((e) => (
              <button type="button" key={e} role="radio" aria-checked={emoji === e} className={emoji === e ? "on" : ""} onClick={() => setEmoji(e)}>{e}</button>
            ))}
          </div>
          <input type="hidden" name="emoji" value={emoji} />
        </div>
      </div>
      <label className="field"><span>For what?</span><input type="text" name="message" required maxLength={280} placeholder="e.g. Saved the launch with that late-night fix" /></label>
      <div><Submit pendingText="Sending…">Send kudos <span className="arr" aria-hidden="true">→</span></Submit></div>
    </ActionForm>
  );
}

export function KudosRemove({ id }: { id: number }) {
  return (
    <ActionForm action={deleteKudos} inlineError={false}>
      <input type="hidden" name="id" value={id} />
      <Submit className="btn sm ghost" pendingText="…">Remove</Submit>
    </ActionForm>
  );
}

/** Start a quick team vote. */
export function PollComposer() {
  return (
    <ActionForm action={createPoll} className="card block poll-compose" resetOnOk>
      <h2>Ask the team</h2>
      <label className="field"><span>Question</span><input type="text" name="question" required maxLength={160} placeholder="e.g. Where should we order lunch on Thursday?" /></label>
      <label className="field"><span>Options <span className="opt">(one per line, 2 to 8)</span></span><textarea name="options" required rows={4} placeholder={"Koshary\nPizza\nSushi"} /></label>
      <div className="grid2">
        <label className="field"><span>Closes on <span className="opt">(optional)</span></span><input type="date" name="closesOn" /></label>
        <label className="toggle" style={{ alignSelf: "end" }}><input type="checkbox" name="notify" defaultChecked /><span><b>Notify everyone</b></span></label>
      </div>
      <div><Submit pendingText="Posting…">Post poll <span className="arr" aria-hidden="true">→</span></Submit></div>
    </ActionForm>
  );
}

export type PollProps = {
  id: number;
  question: string;
  options: string[];
  counts: number[];
  total: number;
  mine: number | null;
  open: boolean;
  closesLabel: string | null;
  byLine: string;
  canManage: boolean;
  closed: boolean;
};

/** One poll: tap an option to vote (or change your vote); results show once you've voted or it closed. */
export function PollBox({ p }: { p: PollProps }) {
  const show = p.mine != null || !p.open;
  const top = Math.max(...p.counts);
  return (
    <div className={"poll" + (p.open ? "" : " closed")}>
      <div className="poll-head">
        <h3>{p.question}</h3>
        <span className="muted">{p.byLine}{p.closesLabel ? ` · ${p.closesLabel}` : ""}</span>
      </div>
      <ActionForm action={votePoll} className="poll-options" inlineError={false}>
        <input type="hidden" name="poll" value={p.id} />
        {p.options.map((o, i) => {
          const pct = p.total ? Math.round((p.counts[i] / p.total) * 100) : 0;
          return (
            <button key={i} type="submit" name="option" value={i} disabled={!p.open}
              className={"poll-opt" + (p.mine === i ? " mine" : "") + (show && p.counts[i] === top && top > 0 ? " lead" : "")}>
              {show ? <i style={{ width: `${pct}%` }} aria-hidden="true" /> : null}
              <span className="poll-label">{p.mine === i ? "✓ " : ""}{o}</span>
              {show ? <span className="poll-n">{pct}% · {p.counts[i]}</span> : null}
            </button>
          );
        })}
      </ActionForm>
      <div className="poll-foot">
        <span className="muted">{p.total} {p.total === 1 ? "vote" : "votes"}{p.open ? (p.mine != null ? " · tap another option to change" : "") : " · closed"}</span>
        {p.canManage ? (
          <span className="row-wrap">
            <ActionForm action={closePoll} inlineError={false}><input type="hidden" name="poll" value={p.id} /><Submit className="btn sm" pendingText="…">{p.closed ? "Reopen" : "Close"}</Submit></ActionForm>
            <ActionForm action={deletePoll} inlineError={false}><input type="hidden" name="poll" value={p.id} /><Submit className="btn sm bad" pendingText="…">Delete</Submit></ActionForm>
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** Profile: set your own birthday. */
export function BirthdayForm({ value }: { value: string | null }) {
  return (
    <ActionForm action={saveMyBirthday} className="row-wrap birthday-form">
      <label className="field"><span>Birthday <span className="opt">(the team gets a reminder on the day)</span></span><input type="date" name="birthday" defaultValue={value ?? ""} /></label>
      <div style={{ alignSelf: "end" }}><Submit className="btn" pendingText="Saving…">Save</Submit></div>
    </ActionForm>
  );
}
