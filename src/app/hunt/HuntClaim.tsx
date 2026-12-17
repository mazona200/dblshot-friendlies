"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { claimHunt } from "@/app/actions";

type Result = Awaited<ReturnType<typeof claimHunt>>;

export function HuntClaim({ code }: { code: string }) {
  const [r, setR] = useState<Result | null>(null);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    claimHunt(code).then(setR).catch(() => setR({ error: "Couldn't reach Friendlies. Check your connection and scan again." }));
  }, [code]);

  if (!r) return <div className="slip scan-card"><div className="scan-spinner" aria-hidden="true" /><h2>Checking your find…</h2></div>;
  if (r.error) {
    return (
      <div className="slip scan-card">
        <div className="scan-icon bad" aria-hidden="true">?</div>
        <h2>Hmm, not this time</h2>
        <p className="muted">{r.error}</p>
        <Link prefetch={false} href="/break" className="btn">Open Break room</Link>
      </div>
    );
  }
  const scored = (r.points ?? 0) > 0;
  return (
    <div className="slip scan-card">
      {scored ? <div className="confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</div> : null}
      <div className="scan-icon in" aria-hidden="true">{scored ? "🎉" : "✓"}</div>
      <span className="label">{r.name}</span>
      {scored ? <div className="scan-time num">+{r.points}</div> : null}
      <p className="muted">{r.ok}</p>
      <Link prefetch={false} href="/break" className="btn primary">See the leaderboard <span className="arr" aria-hidden="true">→</span></Link>
    </div>
  );
}
