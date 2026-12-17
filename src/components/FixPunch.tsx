"use client";

import { useToastAction } from "./toast";
import { fixPunch } from "@/app/actions";
import { Submit } from "./forms";
import { TimeInput } from "./TimeInput";

/** HR only: change a punch's arrival and leaving times, or add a punch on a day with none. */
export function FixPunch({ id, userId, workDate, inTime, outTime, label }: {
  id?: number;
  userId: number;
  workDate: string;
  /** "HH:MM", 24-hour */
  inTime?: string;
  outTime?: string;
  label?: string;
}) {
  const [state, action] = useToastAction(fixPunch);
  return (
    <details className="fix">
      <summary className="btn sm">{label ?? (id ? "Edit times" : "Add punch")}</summary>
      <form action={action} className="fix-form">
        {id ? <input type="hidden" name="id" value={id} /> : <><input type="hidden" name="userId" value={userId} /><input type="hidden" name="workDate" value={workDate} /></>}
        <div className="grid2">
          <div className="field"><span>Arrived</span><TimeInput name="inTime" label="Arrived" required defaultValue={inTime} period="AM" /></div>
          <div className="field"><span>Left</span><TimeInput name="outTime" label="Left" defaultValue={outTime} period="PM" /></div>
        </div>
        {state?.error ? <p className="msg bad" role="alert">{state.error}</p> : null}
        <Submit className="btn ok sm" pendingText="Saving…">{id ? "Save times" : "Add punch"}</Submit>
      </form>
    </details>
  );
}
