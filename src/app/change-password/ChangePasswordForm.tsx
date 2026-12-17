"use client";

import { useActionState, useEffect } from "react";
import { changePassword } from "@/app/actions";
import { Submit } from "@/components/forms";

export function ChangePasswordForm({ first }: { first: boolean }) {
  const [state, action] = useActionState(changePassword, null);
  // Hard navigation so the next page is rendered fresh with the new session state.
  useEffect(() => {
    if (state?.go) window.location.replace(state.go);
  }, [state]);
  return (
    <form action={action} className="slip-body">
      <label className="field">
        <span>{first ? "Temporary password" : "Current password"}</span>
        <input type="password" name="current" id="current" autoComplete="current-password" required />
      </label>
      <label className="field">
        <span>New password</span>
        <input type="password" name="next" id="next" autoComplete="new-password" minLength={8} required />
      </label>
      <label className="field">
        <span>New password again</span>
        <input type="password" name="confirm" id="confirm" autoComplete="new-password" minLength={8} required />
      </label>
      <p className="hint">At least 8 characters, with letters and numbers.</p>
      {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
      {state?.go ? <p className="msg ok" role="status">{state.ok === "in" ? "Logging you in…" : "Saved. Opening Friendlies…"}</p> : null}
      <Submit pendingText="Saving…">Save password <span className="arr" aria-hidden="true">→</span></Submit>
    </form>
  );
}
