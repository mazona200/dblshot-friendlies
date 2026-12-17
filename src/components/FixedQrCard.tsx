"use client";

import { useState } from "react";
import { resetFixedQr } from "@/app/actions";
import { Submit } from "./forms";
import { useToastAction } from "./toast";

/** Settings card: the printed QR poster that never changes. */
export function FixedQrCard({ hasCode }: { hasCode: boolean }) {
  const [, action] = useToastAction(resetFixedQr);
  const [armed, setArmed] = useState(false);
  return (
    <div className="card block">
      <div className="block-head"><h2>Printed QR poster</h2>{hasCode ? <span className="pill s-approved">Ready</span> : null}</div>
      <p className="muted">
        A QR code that never changes. Print the A4 poster, or download the code as PNG (2048&nbsp;px) or SVG for your designer.
        Employees scan it with their phone camera to punch in or out.
      </p>
      {hasCode ? (
        <>
          <div className="row-wrap">
            <a className="btn primary" href="/qr-poster" target="_blank" rel="noreferrer">Open A4 poster <span className="arr" aria-hidden="true">→</span></a>
            <a className="btn" href="/qr-poster/download?format=png">Download PNG</a>
            <a className="btn" href="/qr-poster/download?format=svg">Download SVG</a>
          </div>
          <form action={action} className="row-wrap">
            {armed ? (
              <><Submit className="btn bad sm" pendingText="Replacing…">Yes, make a new code</Submit><button type="button" className="btn sm" onClick={() => setArmed(false)}>Cancel</button></>
            ) : (
              <button type="button" className="btn sm" onClick={() => setArmed(true)}>Make a new code</button>
            )}
            <span className="hint">Use this if a photo of the poster leaves the office. Old printouts stop working.</span>
          </form>
        </>
      ) : (
        <form action={action}>
          <Submit pendingText="Creating…">Create the QR poster <span className="arr" aria-hidden="true">→</span></Submit>
        </form>
      )}
    </div>
  );
}
