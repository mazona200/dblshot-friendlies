"use client";

import { useRef } from "react";
import { renameTeam, setPersonTeam } from "@/app/actions";
import { useToastAction } from "@/components/toast";

/** "Move to…" picker: changing it saves straight away. */
export function MoveTeam({ userId, team, teams, name }: { userId: number; team: string | null; teams: string[]; name: string }) {
  const [, action, pending] = useToastAction(setPersonTeam);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form action={action} ref={form} className="team-move">
      <input type="hidden" name="userId" value={userId} />
      <label className="sr-only" htmlFor={`team-${userId}`}>Team for {name}</label>
      <select id={`team-${userId}`} name="team" defaultValue={team ?? ""} disabled={pending} onChange={() => form.current?.requestSubmit()}>
        <option value="">No team</option>
        {teams.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
    </form>
  );
}

export function RemoveFromTeam({ userId, name, team }: { userId: number; name: string; team: string }) {
  const [, action, pending] = useToastAction(setPersonTeam);
  return (
    <form action={action}>
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="mode" value="remove" />
      <input type="hidden" name="from" value={team} />
      <button className="icon-btn" type="submit" disabled={pending} aria-label={`Take ${name} out of ${team}`} title={`Remove from ${team}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6 6.4 5Z" fill="currentColor" /></svg>
      </button>
    </form>
  );
}

export function AddToTeam({ team, people }: { team: string; people: { id: number; name: string; team: string | null }[] }) {
  const [state, action, pending] = useToastAction(setPersonTeam);
  if (!people.length) return null;
  return (
    <form action={action} className="team-add" key={state?.at}>
      <input type="hidden" name="team" value={team} />
      <input type="hidden" name="mode" value="add" />
      <select name="userId" defaultValue="" required aria-label={`Add someone to ${team}`}>
        <option value="" disabled>Add someone…</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.team ? ` (also in ${p.team})` : ""}</option>)}
      </select>
      <button className="btn" type="submit" disabled={pending}>Add</button>
    </form>
  );
}

export function RenameTeam({ team }: { team: string }) {
  const [, action, pending] = useToastAction(renameTeam);
  return (
    <details className="team-rename">
      <summary>Rename</summary>
      <form action={action}>
        <input type="hidden" name="from" value={team} />
        <input name="to" defaultValue={team} maxLength={60} required aria-label="New team name" />
        <button className="btn" type="submit" disabled={pending}>Save</button>
      </form>
    </details>
  );
}

export function NewTeam({ people }: { people: { id: number; name: string; team: string | null }[] }) {
  const [state, action, pending] = useToastAction(setPersonTeam);
  return (
    <form action={action} className="team-new" key={state?.ok ? state.at : undefined}>
      <input type="hidden" name="mode" value="add" />
      <input name="team" placeholder="New team name" maxLength={60} required aria-label="New team name" />
      <select name="userId" defaultValue="" required aria-label="First member">
        <option value="" disabled>First member…</option>
        {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.team ? ` (in ${p.team})` : ""}</option>)}
      </select>
      <button className="btn primary" type="submit" disabled={pending}>Create team</button>
    </form>
  );
}
