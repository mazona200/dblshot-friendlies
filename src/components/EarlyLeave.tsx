"use client";

import { cancelEarlyLeave, decideEarlyLeave, takeEarlyLeave } from "@/app/social-actions";
import { fmtDate, fmtDuration } from "@/lib/time";
import { ActionForm, Submit } from "./forms";

type Booked = { id: number; workDate: string; minutes: number; note: string | null; status: string; kind: string };

const STATUS: Record<string, [string, string]> = { pending: ["Waiting for CEO", "s-pending"], approved: ["Approved", "s-approved"], declined: ["Declined", "s-rejected"] };

/**
 * "Leaving early or coming in late?": ask the CEO for part of the monthly allowance (2 hours by default).
 * The allowance runs from the 21st to the 20th.
 */
export function EarlyLeaveCard({ allowance, booked, today, periodFrom, periodTo, compact = false }: { allowance: number; booked: Booked[]; today: string; periodFrom: string; periodTo: string; compact?: boolean }) {
  const used = booked.filter((b) => b.status !== "declined").reduce((a, b) => a + b.minutes, 0);
  const left = Math.max(0, allowance - used);
  const steps = Array.from({ length: Math.floor(left / 15) }, (_, i) => (i + 1) * 15);
  if (!allowance) return null;
  return (
    <div className={compact ? "early" : "card block early"}>
      {compact ? null : (
        <div className="block-head"><h2>Late or leaving early?</h2></div>
      )}
      <p className="early-intro">You get <b>{fmtDuration(allowance)}</b> a month to come in late or leave early. Ask here, the CEO approves it, and that time won&apos;t count as late or short hours.</p>
      <div className="early-stats">
        <div><small>You get</small><b>{fmtDuration(allowance)}</b></div>
        <div><small>Used</small><b>{fmtDuration(used)}</b></div>
        <div className={left ? "ok" : "none"}><small>Left</small><b>{fmtDuration(left)}</b></div>
      </div>
      <div className="early-track" role="img" aria-label={`${fmtDuration(used)} of ${fmtDuration(allowance)} used until ${fmtDate(periodTo, { year: undefined })}`}>
        <i style={{ width: `${Math.min(100, (used / allowance) * 100)}%` }} />
      </div>
      {left ? (
        <ActionForm action={takeEarlyLeave} className="early-form" resetOnOk>
          <div className="field wide"><span>What do you need?</span>
            <div className="seg" role="radiogroup">
              <label><input type="radio" name="kind" value="late" /> <span>⏰ Arrive late</span></label>
              <label><input type="radio" name="kind" value="early" defaultChecked /> <span>🚪 Leave early</span></label>
            </div>
          </div>
          <label className="field"><span>Day</span><input type="date" name="date" defaultValue={today} min={periodFrom} required /></label>
          <label className="field"><span>How long?</span>
            <select name="minutes" defaultValue={String(Math.min(60, steps.at(-1) ?? 15))}>
              {steps.map((m) => <option key={m} value={m}>{fmtDuration(m)}</option>)}
            </select>
          </label>
          <label className="field wide"><span>Note <span className="opt">(optional)</span></span><input type="text" name="note" maxLength={200} placeholder="e.g. Doctor's appointment" /></label>
          <div><Submit pendingText="Sending…">Send to the CEO</Submit></div>
        </ActionForm>
      ) : (
        <p className="muted">You&apos;ve used your whole allowance. It resets on the {Number(periodFrom.slice(8))}st, after {fmtDate(periodTo, { year: undefined })}.</p>
      )}
      {booked.length ? (
        <ul className="early-list">
          {booked.map((b) => (
            <li key={b.id}>
              <span>{b.kind === "late" ? "⏰" : "🚪"} <b>{fmtDuration(b.minutes)} {b.kind === "late" ? "late" : "early"}</b> · {b.workDate === today ? "Today" : fmtDate(b.workDate, { year: undefined })}{b.note ? <small> · {b.note}</small> : null}{" "}<span className={"pill " + (STATUS[b.status]?.[1] ?? "")}>{STATUS[b.status]?.[0] ?? b.status}</span></span>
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
      <p className="hint">The CEO approves these. Waiting and approved time comes out of your allowance. It runs from the 21st to the 20th, so it resets after {fmtDate(periodTo, { year: undefined })}.</p>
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
