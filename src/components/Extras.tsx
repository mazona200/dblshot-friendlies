"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import { addQuote, deleteQuote, saveMyPhone, sendWish, setMood, voteQuote } from "@/app/extras-actions";
import { MOODS, WISH_EMOJI } from "@/lib/extras-shared";
import { ActionForm, Submit } from "./forms";

// ---------------- mood ----------------
export function MoodPicker({ mine }: { mine: number | null }) {
  return (
    <ActionForm action={setMood} className="mood-pick" inlineError={false}>
      {MOODS.map((m) => (
        <Submit key={m.v} name="mood" value={String(m.v)} className={"mood-btn" + (mine === m.v ? " on" : "")} pendingText={m.emoji}>
          <span className="mood-emoji" aria-hidden="true">{m.emoji}</span>
          <small>{m.label}</small>
        </Submit>
      ))}
    </ActionForm>
  );
}

// ---------------- quotes ----------------
export function QuoteVote({ id, votes, mine }: { id: number; votes: number; mine: boolean }) {
  return (
    <ActionForm action={voteQuote} inlineError={false}>
      <input type="hidden" name="id" value={id} />
      <Submit className={"btn sm quote-vote" + (mine ? " on" : "")} pendingText="…">😂 {votes}</Submit>
    </ActionForm>
  );
}

export function QuoteRemove({ id }: { id: number }) {
  return (
    <ActionForm action={deleteQuote} inlineError={false}>
      <input type="hidden" name="id" value={id} />
      <Submit className="btn sm ghost" pendingText="…">Remove</Submit>
    </ActionForm>
  );
}

export function QuoteForm({ people }: { people: { id: number; name: string }[] }) {
  return (
    <ActionForm action={addQuote} className="quote-form" resetOnOk>
      <label className="field"><span>What did they say?</span><input type="text" name="text" required maxLength={240} placeholder="e.g. I'll just push it to prod real quick" /></label>
      <label className="field"><span>Who said it?</span>
        <select name="saidBy" required defaultValue="">
          <option value="" disabled>Pick a teammate</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <div><Submit pendingText="Adding…">Add quote</Submit></div>
    </ActionForm>
  );
}

// ---------------- birthday wishes ----------------
export function WishForm({ to, name }: { to: number; name: string }) {
  const [emoji, setEmoji] = useState("🎂");
  return (
    <ActionForm action={sendWish} className="wish-form" resetOnOk>
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="emoji" value={emoji} />
      <div className="emoji-pick" role="radiogroup" aria-label="Emoji">
        {WISH_EMOJI.map((e) => (
          <button type="button" key={e} role="radio" aria-checked={emoji === e} className={emoji === e ? "on" : ""} onClick={() => setEmoji(e)}>{e}</button>
        ))}
      </div>
      <div className="wish-row">
        <input type="text" name="message" required maxLength={200} placeholder={`Happy birthday ${name}! …`} aria-label={`Birthday wish for ${name}`} />
        <Submit className="btn primary sm" pendingText="…">Send</Submit>
      </div>
    </ActionForm>
  );
}

// ---------------- phone ----------------
export function PhoneForm({ value }: { value: string | null }) {
  return (
    <ActionForm action={saveMyPhone} className="row-wrap birthday-form">
      <label className="field"><span>Mobile <span className="opt">(shown in the team directory for call / WhatsApp)</span></span>
        <input type="tel" name="phone" defaultValue={value ?? ""} placeholder="01012345678" inputMode="tel" autoComplete="tel" />
      </label>
      <div style={{ alignSelf: "end" }}><Submit className="btn" pendingText="Saving…">Save</Submit></div>
    </ActionForm>
  );
}

// ---------------- team directory ----------------
export type DirRow = { id: number; name: string; title: string | null; team: string | null; email: string | null; phone: string | null; photo: string | null; initials: string; status: string | null; me: boolean };

/** Egyptian numbers for WhatsApp: 010… → 2010…, +20… → 20…. */
const waNumber = (p: string) => (p.startsWith("+") ? p.slice(1) : p.startsWith("00") ? p.slice(2) : p.startsWith("0") ? `20${p.slice(1)}` : p);

export function Directory({ rows }: { rows: DirRow[] }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? rows.filter((r) => `${r.name} ${r.title ?? ""} ${r.team ?? ""} ${r.email ?? ""}`.toLowerCase().includes(t)) : rows;
  }, [rows, q]);
  return (
    <div className="card block people-dir">
      <div className="people-tools">
        <label className="search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 4.03 11.6l4.43 4.43 1.42-1.42-4.43-4.43A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z" fill="currentColor" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, job or team" aria-label="Search the team" />
        </label>
      </div>
      {list.length ? (
        <ul className="dir-list">
          {list.map((r) => (
            <li key={r.id} className="dir-row">
              {r.photo ? <img className="initials photo" src={r.photo} alt="" loading="lazy" /> : <span className="initials" aria-hidden="true">{r.initials}</span>}
              <span className="dir-main">
                <b>{r.name}{r.me ? " (you)" : ""}</b>
                <small>{[r.title, r.team].filter(Boolean).join(" · ") || "Dblshot"}</small>
                {r.status ? <span className="dir-status">{r.status}</span> : null}
              </span>
              <span className="dir-actions">
                {r.phone && !r.me ? (
                  <>
                    <a className="btn sm" href={`tel:${r.phone}`} aria-label={`Call ${r.name}`}>📞<span className="dir-lbl"> Call</span></a>
                    <a className="btn sm" href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${r.name}`}>💬<span className="dir-lbl"> WhatsApp</span></a>
                  </>
                ) : null}
                {r.email && !r.me ? <a className="btn sm ghost" href={`mailto:${r.email}`} aria-label={`Email ${r.name}`}>✉️</a> : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">No one matches &ldquo;{q}&rdquo;.</div>
      )}
    </div>
  );
}
