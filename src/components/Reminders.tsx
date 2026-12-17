"use client";

import { useState } from "react";
import { addReminder, deleteReminder } from "@/app/social-actions";
import { ActionForm, Submit } from "./forms";

/** Add a reminder to the calendar. Bosses can share it with the whole team. */
export function ReminderForm({ today, canShare }: { today: string; canShare: boolean }) {
  const [allDay, setAllDay] = useState(false);
  return (
    <ActionForm action={addReminder} className="card block reminder-form" resetOnOk>
      <div className="block-head"><h2>Add a reminder</h2><span className="label">🔔 You get a notification</span></div>
      <label className="field"><span>What</span><input type="text" name="title" required maxLength={120} placeholder="e.g. Send the monthly report" /></label>
      <div className="reminder-when">
        <label className="field"><span>Day</span><input type="date" name="date" required min={today} defaultValue={today} /></label>
        {allDay ? null : <label className="field"><span>Time</span><input type="time" name="time" required defaultValue="10:00" /></label>}
        <label className="toggle"><span>All day</span><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /></label>
      </div>
      <label className="field"><span>Note (optional)</span><input type="text" name="note" maxLength={500} placeholder="Anything to remember" /></label>
      {canShare ? (
        <label className="toggle"><span>Share with everyone<small>Shows on the team calendar and notifies everyone</small></span><input type="checkbox" name="everyone" /></label>
      ) : null}
      <div><Submit pendingText="Adding…">Add reminder</Submit></div>
      <p className="hint">The notification arrives at the time you pick (9:00 AM for all-day ones), sometimes up to 15 minutes late. Reminders also appear in your phone calendar if you added your calendar link below.</p>
    </ActionForm>
  );
}

export function ReminderRemove({ id }: { id: number }) {
  return (
    <ActionForm action={deleteReminder} inlineError={false}>
      <input type="hidden" name="id" value={id} />
      <Submit className="btn sm ghost" pendingText="…">Remove</Submit>
    </ActionForm>
  );
}
