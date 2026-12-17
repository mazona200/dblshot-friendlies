"use client";

import { useActionState, useEffect, useState } from "react";
import { login } from "@/app/actions";
import { Submit } from "@/components/forms";

export function LoginForm({ next = "" }: { next?: string }) {
  const [state, action] = useActionState(login, null);
  const [show, setShow] = useState(false);
  // Hard navigation so the next page is rendered fresh with the new session state.
  useEffect(() => {
    if (state?.go) window.location.replace(state.go);
  }, [state]);
  return (
    <form action={action} className="slip-body auth2-form">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {next.startsWith("/scan") ? <p className="msg ok">Log in once and your punch goes through.</p> : null}
      <label className="field">
        <span>Work email</span>
        <input type="text" inputMode="email" name="username" id="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus placeholder="you@dblshot.co" />
      </label>
      <label className="field">
        <span>Password</span>
        <span className="pw-wrap">
          <input type={show ? "text" : "password"} name="password" id="password" autoComplete="current-password" required />
          <button type="button" className="pw-eye" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}>
            {show ? "Hide" : "Show"}
          </button>
        </span>
      </label>
      {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
      {state?.go ? <p className="msg ok" role="status">{state.ok === "in" ? "Logging you in…" : "Saved. Opening Friendlies…"}</p> : null}
      <Submit pendingText="Logging in…">Log in <span className="arr" aria-hidden="true">→</span></Submit>
    </form>
  );
}
