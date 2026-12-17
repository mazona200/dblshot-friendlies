"use client";

import { useToastAction } from "./toast";
import { decideRequest } from "@/app/actions";
import { Submit } from "./forms";

export function DecideForm({ id, approveLabel }: { id: number; approveLabel: string }) {
  const [state, action] = useToastAction(decideRequest);
  return (
    <form action={action} className="decide">
      <input type="hidden" name="id" value={id} />
      <input type="text" name="comment" id={`c-${id}`} placeholder="Comment (optional)" maxLength={300} aria-label="Comment for this decision" />
      <div className="btns">
        <Submit className="btn ok" name="action" value="approved" pendingText="Saving…">{approveLabel} <span className="arr" aria-hidden="true">→</span></Submit>
        <Submit className="btn bad" name="action" value="rejected" pendingText="Saving…">Decline</Submit>
      </div>
      {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
    </form>
  );
}
