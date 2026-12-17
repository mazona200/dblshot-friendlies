"use client";

import { useActionState, useEffect } from "react";
import { deleteMyAccount } from "@/app/actions";
import { Submit } from "@/components/forms";

export function DeleteAccountForm() {
  const [state, action] = useActionState(deleteMyAccount, null);
  useEffect(() => { if (state?.go) window.location.replace(state.go); }, [state]);
  return (
    <form action={action} className="slip-body">
      <label className="field"><span>Your password</span><input type="password" name="password" id="password" autoComplete="current-password" required /></label>
      <label className="field"><span>Type DELETE to confirm</span><input type="text" name="confirm" id="confirm" autoCapitalize="characters" autoComplete="off" required /></label>
      {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
      {state?.ok ? <p className="msg ok" role="status">{state.ok}</p> : null}
      <Submit className="btn bad" pendingText="Deleting…">Delete my account permanently</Submit>
    </form>
  );
}
