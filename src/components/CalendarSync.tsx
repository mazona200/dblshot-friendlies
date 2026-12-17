"use client";

import { useState } from "react";
import { getCalendarToken, resetCalendarToken } from "@/app/actions";
import { emitToast } from "./toast";

/** "Put my time off on my phone calendar": a private link Apple, Google and Outlook Calendar keep in sync. */
export function CalendarSync({ initialToken, origin }: { initialToken: string | null; origin: string }) {
  const [token, setToken] = useState(initialToken);
  const [busy, setBusy] = useState(false);

  const https = token ? `${origin}/cal/${token}.ics` : "";
  const webcal = https.replace(/^https?:/, "webcal:");
  const google = `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`;
  const outlook = `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=${encodeURIComponent("Friendlies")}`;

  async function setup() {
    setBusy(true);
    const r = await getCalendarToken();
    setBusy(false);
    if (r.token) setToken(r.token); else emitToast({ error: r.error ?? "Couldn't make your calendar link." });
  }
  async function copy() {
    try { await navigator.clipboard.writeText(https); emitToast({ ok: "Link copied. Paste it into your calendar app as a subscription." }); }
    catch { emitToast({ error: "Couldn't copy. Press and hold the link to copy it." }); }
  }
  async function reset() {
    if (!window.confirm("Make a new link? The old one will stop working, so anywhere you added it needs the new one.")) return;
    setBusy(true);
    const r = await resetCalendarToken();
    setBusy(false);
    if (r.token) { setToken(r.token); emitToast({ ok: "New link made. Add it to your calendar again." }); }
  }

  return (
    <div className="card block cal-sync">
      <div className="block-head"><h2>Connect to Apple Calendar</h2><span className="label">Private to you</span></div>
      <p className="muted">Your leave, work-from-home days, reminders and public holidays appear in your phone calendar (Apple, Google or Outlook) and stay up to date. Reminders ring there too. Only the kind of leave is shown, never your note.</p>
      {!token ? (
        <div><button type="button" className="btn primary" onClick={setup} disabled={busy}>{busy ? "Making your link…" : "Set up my calendar link"}</button></div>
      ) : (
        <>
          <div className="row-wrap">
            <a className="btn ok" href={webcal}>Add to Apple Calendar</a>
            <a className="btn" href={google} target="_blank" rel="noreferrer">Google Calendar</a>
            <a className="btn" href={outlook} target="_blank" rel="noreferrer">Outlook</a>
          </div>
          <div className="row-wrap">
            <button type="button" className="btn sm" onClick={copy}>Copy link</button>
            <button type="button" className="btn sm" onClick={reset} disabled={busy}>Make a new link</button>
          </div>
          <p className="hint">Anyone with this link can see your time off, so keep it to yourself. Calendar apps refresh it every few hours, so new items can take a while to appear. On iPhone, if the button does nothing: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar, and paste the copied link.</p>
        </>
      )}
    </div>
  );
}

/** Adds one request to the phone's calendar (an .ics file). */
export function AddToCalendar({ requestId }: { requestId: number }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const r = await getCalendarToken();
    setBusy(false);
    if (r.token) window.location.href = `/cal/${r.token}/${requestId}.ics`;
    else emitToast({ error: r.error ?? "Couldn't make the calendar file." });
  }
  return <button type="button" className="btn sm" onClick={go} disabled={busy}>{busy ? "…" : "Add to calendar"}</button>;
}
