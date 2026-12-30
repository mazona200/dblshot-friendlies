"use client";

import { useOptimistic, useSyncExternalStore, useTransition } from "react";
import { setCompanyAlert } from "@/app/actions";
import { COMPANY_ALERTS, type CompanyAlert } from "@/lib/prefs";
import { emitToast } from "./toast";

const noop = () => () => {};

/** Settings card: turns a kind of notification off for the whole company. Each switch saves on its own. */
export function CompanyAlerts({ off }: { off: string[] }) {
  const [, start] = useTransition();
  const [shown, flip] = useOptimistic(off, (now: string[], t: { k: string; on: boolean }) => [...now.filter((x) => x !== t.k), ...(t.on ? [] : [t.k])]);
  // Locked until the page is ready, so an early tap can't move a switch without saving it.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const toggle = (k: CompanyAlert) => {
    const on = shown.includes(k);
    start(async () => {
      flip({ k, on });
      try { emitToast(await setCompanyAlert(k, on)); } catch { emitToast({ error: "Couldn't save. Check your connection and try again." }); }
    });
  };
  return (
    <div className="card block">
      <div className="block-head"><h2>Notifications for everyone</h2><span className="muted">{shown.length ? `${shown.length} off` : "All on"}</span></div>
      <p className="hint">Switch one off and nobody in the company gets it. It saves right away.</p>
      <div>
        {(Object.keys(COMPANY_ALERTS) as CompanyAlert[]).map((k) => (
          <label key={k} className="switch-row">
            <span className="switch-text"><strong>{COMPANY_ALERTS[k].label}</strong><span className="hint">{COMPANY_ALERTS[k].hint}</span></span>
            <input type="checkbox" role="switch" className="switch" checked={!shown.includes(k)} disabled={!ready} onChange={() => toggle(k)} />
          </label>
        ))}
      </div>
      <p className="hint">Always on: requests and their answers, punch fixes, account messages, room cancellations and calendar reminders. For announcements, you choose each time you post.</p>
    </div>
  );
}
