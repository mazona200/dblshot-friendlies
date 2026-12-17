"use client";

import { cancelEarlyLeave, decideEarlyLeave, takeEarlyLeave } from "@/app/social-actions";
import { fmtDate, fmtDuration } from "@/lib/time";
import { ActionForm, Submit } from "./forms";

type Booked = { id: number; workDate: string; minutes: number; note: string | null; status: string };

const STATUS: Record<string, [string, string]> = { pending: ["Waiting for CEO", "s-pending"], approved: ["Approved", "s-approved"], declined: ["Declined", "s-rejected"] };

/** "Leaving early?": ask the CEO for part of the monthly early-leave allowance (2 hours by default). */
export function EarlyLeaveCard({ allowance, booked, today, compact = false }: { allowance: number; booked: Booked[]; today: string; compact?: boolean }) {
  const used = booked.filter((b) => b.status !== "declined").reduce((a, b) => a + b.minutes, 0);
  const left = Math.max(0, allowance - used);
  const steps = Array.from({ length: Math.floor(left / 15) }, (_, i) => (i + 1) * 15);
  if (!allowance) return null;
  return (
    <div className={compact ? "early" : "card block early"}>
      {compact ? null : (
        <div className="block-head"><h2>Leaving early?</h2></div>
      )}
      <p className="early-intro">You get <b>{fmtDuration(allowance)}</b> a month to leave before the end of the day. Ask here, the CEO approves it, and that time won&apos;t count as short hours.</p>
      <div className="early-stats">
        <div><small>You get</small><b>{fmtDuration(allowance)}</b></div>
        <div><small>Used</small><b>{fmtDuration(used)}</b></div>
        <div className={left ? "ok" : "none"}><small>Left</small><b>{fmtDuration(left)}</b></div>
      </div>
      <div className="early-track" role="img" aria-label={`${fmtDuration(used)} of ${fmtDuration(allowance)} early leave used this month`}>
        <i style={{ width: `${Math.min(100, (used / allowance) * 100)}%` }} />
      </div>
      {left ? (
        <ActionForm action={takeEarlyLeave} className="early-form" resetOnOk>
          <label className="field"><span>Day</span><input type="date" name="date" defaultValue={today} min={today.slice(0, 8) + "01"} required /></label>
          <label className="field"><span>Leave how early?</span>
            <select name="minutes" defaultValue={String(Math.min(60, steps.at(-1) ?? 15))}>
              {steps.map((m) => <option key={m} value={m}>{fmtDuration(m)} earlier</option>)}
            </select>
          </label>
          <label className="field wide"><span>Note <span className="opt">(optional)</span></span><input type="text" name="note" maxLength={200} placeholder="e.g. Doctor's appointment" /></label>
          <div><Submit pendingText="Sending…">Ask for early leave</Submit></div>
        </ActionForm>
      ) : (
        <p className="muted">You&apos;ve used all your early leave this month. It resets on the 1st.</p>
      )}
      {booked.length ? (
        <ul className="early-list">
          {booked.map((b) => (
            <li key={b.id}>
              <span><b>{fmtDuration(b.minutes)}</b> · {b.workDate === today ? "Today" : fmtDate(b.workDate, { year: undefined })}{b.note ? <small> · {b.note}</small> : null}{" "}<span className={"pill " + (STATUS[b.status]?.[1] ?? "")}>{STATUS[b.status]?.[0] ?? b.status}</span></span>
              {b.workDate >= today || b.status === "declined" ? (
                <ActionForm action={cancelEarlyLeave} inlineError={false}>
                  <input type="hidden" name="id" value={b.id} />
                  <Submit className="btn sm" pendingText="…">{b.status === "declined" ? "Remove" : "Cancel"}</Submit>
                </ActionForm>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      <p className="hint">The CEO approves early leave. Waiting and approved time comes out of your allowance; it resets on the 1st of every month.</p>
    </div>
  );
}

/** CEO: approve or decline one early-leave request. */
export function EarlyDecide({ id }: { id: number }) {
  return (
    <ActionForm action={decideEarlyLeave} className="decide">
      <input type="hidden" name="id" value={id} />
      <div className="btns">
        <Submit className="btn ok" name="action" value="approved" pendingText="Saving…">Approve</Submit>
        <Submit className="btn bad" name="action" value="declined" pendingText="Saving…">Decline</Submit>
      </div>
    </ActionForm>
  );
}
