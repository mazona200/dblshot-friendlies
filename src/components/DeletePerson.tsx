"use client";

import { useState } from "react";
import { deletePerson } from "@/app/actions";
import { ActionForm, Submit } from "./forms";

/** Danger zone on a person's page: permanently delete their account. */
export function DeletePerson({ id, name }: { id: number; name: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const first = name.split(" ")[0];
  return (
    <div className="card block danger-zone">
      <h2>Delete account</h2>
      <p className="muted">Removes {first} and everything linked to them: requests, punches, leave balance and notifications. This can&apos;t be undone. To only block their login, switch off <b>Active</b> above instead.</p>
      {!open ? (
        <div><button type="button" className="btn bad" onClick={() => setOpen(true)}>Delete {first}&apos;s account…</button></div>
      ) : (
        <ActionForm action={deletePerson} className="stack">
          <input type="hidden" name="id" value={id} />
          <label className="field"><span>Type DELETE to confirm</span>
            <input type="text" name="confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="DELETE" />
          </label>
          <div className="row-wrap">
            <Submit className="btn bad-solid" pendingText="Deleting…" disabled={typed.trim().toUpperCase() !== "DELETE"}>Delete permanently</Submit>
            <button type="button" className="btn" onClick={() => { setOpen(false); setTyped(""); }}>Cancel</button>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
