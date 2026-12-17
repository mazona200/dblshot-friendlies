"use client";

import { useEffect, useState } from "react";

type OS = "android" | "ios" | "other";

/** Shows the right install steps for the visitor's phone, with a switch for the other one. */
export function DownloadChoice() {
  const [os, setOs] = useState<OS>("android");
  useEffect(() => {
    const ua = navigator.userAgent;
    const detected: OS = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? "ios" : "other";
    const t = setTimeout(() => setOs(detected === "other" ? "android" : detected), 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="slip-body">
      <div className="cz-seg" role="tablist" aria-label="Phone type">
        <button type="button" role="tab" aria-selected={os === "android"} className="cz-opt" onClick={() => setOs("android")}>Android</button>
        <button type="button" role="tab" aria-selected={os === "ios"} className="cz-opt" onClick={() => setOs("ios")}>iPhone</button>
      </div>

      {os === "android" ? (
        <>
          <a className="btn primary" href="/downloads/dblshot-friendlies.apk" download>Download for Android <span className="arr" aria-hidden="true">→</span></a>
          <ol className="dl-steps">
            <li>Open the downloaded file.</li>
            <li>If asked, allow installs from this source.</li>
            <li>Tap <b>Install</b>, then open Friendlies.</li>
          </ol>
          <p className="hint">Version 1.2 · 14 MB</p>
        </>
      ) : (
        <ol className="dl-steps">
          <li>Open <b>dblshot-friendlies.vercel.app</b> in <b>Safari</b>.</li>
          <li>Tap the <b>Share</b> button.</li>
          <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
        </ol>
      )}
    </div>
  );
}
