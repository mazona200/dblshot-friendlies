"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { signUp } from "@/app/actions";
import { Submit } from "@/components/forms";

const DOMAIN = "@dblshot.co";

export function SignUpForm() {
  const [state, action] = useActionState(signUp, null);
  const [email, setEmail] = useState("");
  const e = email.trim().toLowerCase();
  const after = e.split("@")[1] ?? "";
  // Only complain once what they typed after the @ can no longer become dblshot.co.
  const wrongDomain = e.includes("@") && !DOMAIN.slice(1).startsWith(after);

  if (state?.ok) {
    return (
      <div className="slip">
        <div className="slip-head">
          <span className="label">Request sent</span>
          <h2>You&apos;re almost in</h2>
          <p className="muted">An admin has been notified. Once they approve your account, log in with your work email and the password you just chose. Ask HR if it takes more than a day.</p>
        </div>
        <div className="slip-body">
          <Link prefetch={false} href="/login" className="btn primary">Go to login <span className="arr" aria-hidden="true">→</span></Link>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="slip">
      <div className="slip-head">
        <span className="label">New to Dblshot</span>
        <h2>Create your account</h2>
        <p className="muted">Use your @dblshot.co work email.</p>
      </div>
      <div className="slip-body">
        <label className="field"><span>Full name</span>
          <input type="text" name="name" id="name" autoComplete="name" required placeholder="e.g. Nour Ahmed" /></label>
        <label className="field"><span>Work email</span>
          <input type="email" name="email" id="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required
            value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder="nour.ahmed@dblshot.co"
            pattern="[A-Za-z0-9._%+\-]+@[Dd][Bb][Ll][Ss][Hh][Oo][Tt]\.[Cc][Oo]" title="Your @dblshot.co work email"
            aria-invalid={wrongDomain || undefined} /></label>
        {wrongDomain ? <p className="msg bad" role="alert">Only @dblshot.co work emails can sign up.</p> : null}
        <label className="field"><span>Job title <span className="opt">(optional)</span></span>
          <input type="text" name="title" id="title" autoComplete="organization-title" placeholder="e.g. Media Buyer" /></label>
        <div className="grid2">
          <label className="field"><span>Password</span><input type="password" name="password" id="password" autoComplete="new-password" minLength={8} required /></label>
          <label className="field"><span>Password again</span><input type="password" name="confirm" id="confirm" autoComplete="new-password" minLength={8} required /></label>
        </div>
        <p className="hint">At least 8 characters, with letters and numbers.</p>
        {/* Hidden from people; bots fill it in. */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }} />
        {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
        <Submit pendingText="Sending…">Request account <span className="arr" aria-hidden="true">→</span></Submit>
      </div>
    </form>
  );
}
