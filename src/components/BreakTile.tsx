"use client";

import { useEffect, useState } from "react";
import { BREAK_TOTAL, mmss, readBreak, type BreakDay } from "@/lib/breakTimer";
import { Tile } from "./Tile";

/** Today's break time left, live while a break is running. */
export function BreakTile() {
  const [b, setB] = useState<BreakDay>({ used: 0, since: null });
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => { setB(readBreak()); setNow(Date.now()); };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, []);
  const running = b.since !== null;
  const used = Math.min(BREAK_TOTAL, Math.round(b.used + (running && now ? Math.max(0, now - b.since!) / 1000 : 0)));
  const left = BREAK_TOTAL - used;
  return (
    <Tile icon="break" title="Break" href="/break" value={<>{mmss(left)} <small>left</small></>}
      pill={!left ? { text: "Used", tone: "bad" } : running ? { text: "On break", tone: "good" } : { text: used ? "Paused" : "Ready", tone: "none" }}
      note={!left ? "Resets tomorrow" : running ? "Break ongoing" : used ? `${mmss(used)} used` : "30 minutes today"} />
  );
}
