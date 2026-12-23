// Pieces every break room game uses.
import { useEffect, useRef, useState } from "react";
import type { Metrics } from "@/lib/games";

export type GameProps = { onFinish: (m: Metrics) => void };

// Kept outside components so event handlers can call them freely.
export const now = () => performance.now();
export const rand = (n: number) => Math.floor(Math.random() * n);
export function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Counts down from `seconds` and calls onDone once at zero. */
export function useCountdown(seconds: number, onDone: () => void) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    const end = now() + seconds * 1000;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - now()) / 1000));
      setLeft(l);
      if (l === 0) { clearInterval(id); done.current(); }
    }, 200);
    return () => clearInterval(id);
  }, [seconds]);
  return left;
}

export function TimeBar({ left, total }: { left: number; total: number }) {
  return (
    <div className="g-timebar" aria-label={`${left} seconds left`}>
      <span style={{ width: `${(left / total) * 100}%` }} className={left <= 10 ? "low" : ""} />
      <b className="num">{left}s</b>
    </div>
  );
}
