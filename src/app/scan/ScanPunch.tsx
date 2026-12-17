"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { punchByFixedQr, punchByQr } from "@/app/actions";
import { buzz } from "@/lib/native";
import { getLocation } from "@/lib/geo";

type Result = Awaited<ReturnType<typeof punchByQr>>;

/** Punches as soon as the page opens from a scanned office QR. */
export function ScanPunch({ token, fixed = "", name, needLocation = false }: { token: string; fixed?: string; name: string; needLocation?: boolean }) {
  const [result, setResult] = useState<Result | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      // When the office range check is on, send the phone's location with the scan.
      const here = needLocation ? await getLocation() : null;
      return fixed ? punchByFixedQr(fixed, here) : punchByQr(token, here);
    })().then((r) => { buzz(r.error ? "error" : "success"); setResult(r); }).catch(() => setResult({ error: "Couldn't reach Friendlies. Check your connection and scan again." }));
  }, [token, fixed, needLocation]);

  if (!result) {
    return (
      <div className="slip scan-card">
        <div className="scan-spinner" aria-hidden="true" />
        <h2>Punching you in, {name}…</h2>
      </div>
    );
  }
  if (result.error) {
    return (
      <div className="slip scan-card">
        <div className="scan-icon bad" aria-hidden="true">!</div>
        <h2>That didn&apos;t work</h2>
        <p className="muted">{result.error}</p>
        <Link prefetch={false} href="/" className="btn">Open Friendlies</Link>
      </div>
    );
  }
  return (
    <div className="slip scan-card">
      <div className={"scan-icon " + (result.mode === "out" ? "out" : "in")} aria-hidden="true">✓</div>
      <span className="label">{result.mode === "out" ? "Punched out" : "Punched in"}</span>
      <div className="scan-time num">{result.time}</div>
      <p className="muted">{result.ok}</p>
      <Link prefetch={false} href="/" className="btn primary">Open Friendlies <span className="arr" aria-hidden="true">→</span></Link>
    </div>
  );
}
