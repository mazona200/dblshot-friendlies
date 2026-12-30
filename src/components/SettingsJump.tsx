"use client";

const PLACES = { leave: "Leave", hours: "Hours", daysoff: "Days off", office: "Office", punching: "Punching", alerts: "Notifications", qr: "QR codes" };

/** Phones: a row of shortcuts, because Settings is long. Buttons, not links, so unsaved changes aren't questioned. */
export function SettingsJump() {
  return (
    <nav className="jump" aria-label="Settings sections">
      {Object.entries(PLACES).map(([id, label]) => (
        <button key={id} type="button" className="chip" onClick={() => document.getElementById(`set-${id}`)?.scrollIntoView({ behavior: "instant", block: "start" })}>{label}</button>
      ))}
    </nav>
  );
}
