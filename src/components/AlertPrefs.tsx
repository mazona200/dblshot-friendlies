"use client";

import { ALERTS, type Alerts } from "@/lib/prefs";
import { usePrefs } from "./Prefs";

/** Which automatic notifications this person wants. Saved to their account, so it applies on every device. */
export function AlertPrefs({ off = [], title = "Reminders and alerts" }: { off?: string[]; title?: string }) {
  const { prefs, update } = usePrefs();
  return (
    <div className="card block">
      <div className="block-head"><h2>{title}</h2></div>
      <ul className="alert-prefs">
        {(Object.keys(ALERTS) as (keyof Alerts)[]).map((k) => (
          <li key={k}>
            <label className="wg-switch">
              <input type="checkbox" checked={prefs.alerts[k] && !off.includes(k)} disabled={off.includes(k)} onChange={() => update({ alerts: { ...prefs.alerts, [k]: !prefs.alerts[k] } })} />
              <span><b>{ALERTS[k].label}</b><small className="muted">{off.includes(k) ? "Turned off for everyone by an admin." : ALERTS[k].hint}</small></span>
            </label>
          </li>
        ))}
      </ul>
      <p className="hint">These arrive as phone notifications, so each device needs notifications turned on.</p>
    </div>
  );
}
