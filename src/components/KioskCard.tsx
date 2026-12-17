"use client";

import { useState } from "react";
import { resetKiosk } from "@/app/actions";
import { Submit } from "./forms";
import { useToastAction } from "./toast";

/** Settings card: open or replace the link for the office QR screen. */
export function KioskCard({ kioskKey }: { kioskKey: string | null }) {
  const [, action] = useToastAction(resetKiosk);
  const [armed, setArmed] = useState(false);
  const link = kioskKey ? `/kiosk?k=${encodeURIComponent(kioskKey)}` : null;

  return (
    <div className="card block kiosk-card">
      <div className="block-head"><h2>Office QR screen</h2>{link ? <span className="pill s-approved">Ready</span> : null}</div>
      <p className="muted">
        Put a tablet, old phone or TV near the office door and open this link on it. It shows a QR code that changes every 30 seconds.
        Employees scan it with their phone camera to punch in or out. The screen doesn&apos;t need anyone logged in.
      </p>
      {link ? (
        <>
          <div className="row-wrap">
            <a className="btn primary" href={link} target="_blank" rel="noreferrer">Open QR screen <span className="arr" aria-hidden="true">→</span></a>
            <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}${link}`).catch(() => {})}>Copy link</button>
          </div>
          <form action={action} className="row-wrap">
            {armed ? (
              <><Submit className="btn bad sm" pendingText="Replacing…">Yes, replace the link</Submit><button type="button" className="btn sm" onClick={() => setArmed(false)}>Cancel</button></>
            ) : (
              <button type="button" className="btn sm" onClick={() => setArmed(true)}>Make a new link</button>
            )}
            <span className="hint">Use this if the link leaks. The old screen stops working.</span>
          </form>
        </>
      ) : (
        <form action={action}>
          <Submit pendingText="Setting up…">Set up the QR screen <span className="arr" aria-hidden="true">→</span></Submit>
        </form>
      )}
    </div>
  );
}
