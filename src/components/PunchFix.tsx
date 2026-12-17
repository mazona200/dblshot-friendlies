"use client";

import { decidePunchFix, requestPunchFix } from "@/app/actions";
import { Submit } from "./forms";
import { useToastAction } from "./toast";
import { TimeInput } from "./TimeInput";

/** Employee: ask HR to fix a day with a missing or wrong punch. */
export function AskFix({ date, punchId, needIn }: { date: string; punchId?: number; needIn: boolean }) {
  const [state, action] = useToastAction(requestPunchFix);
  if (state?.ok) return <span className="pill s-pending">Fix requested</span>;
  return (
    <details className="fix">
      <summary className="btn sm">Ask HR to fix</summary>
      <form action={action} className="fix-form">
        <input type="hidden" name="workDate" value={date} />
        {punchId ? <input type="hidden" name="punchId" value={punchId} /> : null}
        <div className="grid2">
          <div className="field"><span>Arrived</span><TimeInput name="inTime" label="Arrived" required={needIn} period="AM" /></div>
          <div className="field"><span>Left</span><TimeInput name="outTime" label="Left" period="PM" /></div>
        </div>
        <label className="field"><span>What happened?</span><input type="text" name="reason" maxLength={300} required placeholder="e.g. Phone died, forgot to punch out" /></label>
        {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
        <Submit className="btn ok sm" pendingText="Sending…">Send to HR</Submit>
      </form>
    </details>
  );
}

/** HR: approve or decline a fix request. */
export function DecideFix({ id }: { id: number }) {
  const [state, action] = useToastAction(decidePunchFix);
  return (
    <form action={action} className="decide">
      <input type="hidden" name="id" value={id} />
      <input type="text" name="comment" id={`fc-${id}`} placeholder="Comment (optional)" maxLength={300} aria-label="Comment" />
      <div className="btns">
        <Submit className="btn ok" name="action" value="approved" pendingText="Saving…">Approve fix</Submit>
        <Submit className="btn bad" name="action" value="rejected" pendingText="Saving…">Decline</Submit>
      </div>
      {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
    </form>
  );
}
