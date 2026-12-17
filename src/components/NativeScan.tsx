"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { buzz, scanOfficeQr } from "@/lib/native";

/** In the phone app: opens the native QR scanner and goes straight to the punch result. */
export function NativeScanButton({ label, className = "btn primary" }: { label: string; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setErr(null);
    setBusy(true);
    await buzz("tap");
    const r = await scanOfficeQr();
    setBusy(false);
    if (r.ok) router.push(r.path);
    else if (!("cancelled" in r)) { setErr(r.error); buzz("error"); }
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <button type="button" className={className} onClick={go} disabled={busy}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M7 12h10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        {busy ? "Opening scanner…" : label}
      </button>
      {err ? <p className="msg bad" role="alert">{err}</p> : null}
    </div>
  );
}
