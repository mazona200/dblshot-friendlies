"use client";

import { useToastAction } from "./toast";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";

export function Submit({ children, className = "btn primary", pendingText, name, value, disabled, formNoValidate }: {
  children: React.ReactNode;
  className?: string;
  pendingText?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
  /** For a second button (e.g. Decline) that doesn't need the form filled in. */
  formNoValidate?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending || disabled} name={name} value={value} formNoValidate={formNoValidate}>
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

type Action = (s: ActionState, fd: FormData) => Promise<ActionState>;

/** A form bound to a server action that shows the result as a toast (and an inline error). */
export function ActionForm({ action, children, className, inlineError = true, resetOnOk = false }: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  inlineError?: boolean;
  resetOnOk?: boolean;
}) {
  const [state, formAction] = useToastAction(action);
  return (
    <form action={formAction} className={className} key={resetOnOk && state?.ok ? state.at : undefined}>
      {children}
      {inlineError && state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
      {state?.secret ? (
        <div className="secret" role="status">
          <span>{state.ok} Give them these details. They&apos;ll be asked to pick their own password when they first log in. This is the only time it&apos;s shown.</span>
          <code>{state.secret}</code>
        </div>
      ) : null}
    </form>
  );
}
