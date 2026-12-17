import { useEffect, useMemo, useRef, useState } from "react";
import type { Metrics } from "@/lib/games";

export type GameProps = { onFinish: (m: Metrics) => void };

// Kept outside components so event handlers can call them freely.
const now = () => performance.now();
const rand = (n: number) => Math.floor(Math.random() * n);
function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = rand(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Counts down from `seconds` and calls onDone once at zero. */
function useCountdown(seconds: number, onDone: () => void) {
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

function TimeBar({ left, total }: { left: number; total: number }) {
  return (
    <div className="g-timebar" aria-label={`${left} seconds left`}>
      <span style={{ width: `${(left / total) * 100}%` }} className={left <= 10 ? "low" : ""} />
      <b className="num">{left}s</b>
    </div>
  );
}

/* ---------------- Memory match ---------------- */
const MEMORY_ICONS = ["☕", "💻", "📎", "🗂️", "🖨️", "🪴", "📅", "🎧"];
type MCard = { id: number; icon: string; up: boolean; done: boolean };

export function Memory({ onFinish }: GameProps) {
  const [deck, setDeck] = useState<MCard[]>(() => shuffle([...MEMORY_ICONS, ...MEMORY_ICONS]).map((icon, id) => ({ id, icon, up: false, done: false })));
  const [open, setOpen] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [lock, setLock] = useState(false);
  const start = useRef<number | null>(null);

  const flip = (i: number) => {
    const c = deck[i];
    if (lock || c.up || c.done) return;
    if (start.current === null) start.current = now();
    const next = deck.map((x, k) => (k === i ? { ...x, up: true } : x));
    const opened = [...open, i];
    setDeck(next);
    if (opened.length < 2) { setOpen(opened); return; }
    const m = moves + 1;
    setMoves(m);
    setOpen([]);
    const [a, b] = opened;
    if (next[a].icon === next[b].icon) {
      const done = next.map((x, k) => (k === a || k === b ? { ...x, done: true } : x));
      setDeck(done);
      if (done.every((x) => x.done)) setTimeout(() => onFinish({ moves: m, seconds: Math.max(5, Math.round((now() - (start.current ?? now())) / 1000)) }), 500);
    } else {
      setLock(true);
      setTimeout(() => { setDeck((d) => d.map((x, k) => (k === a || k === b ? { ...x, up: false } : x))); setLock(false); }, 700);
    }
  };

  return (
    <div className="g-wrap">
      <div className="g-hud"><span><b className="num">{moves}</b> moves</span><span><b className="num">{deck.filter((c) => c.done).length / 2}</b>/8 pairs</span></div>
      <div className="memory-grid">
        {deck.map((c, i) => (
          <button key={c.id} type="button" className={"mcard" + (c.up || c.done ? " up" : "") + (c.done ? " done" : "")} onClick={() => flip(i)} aria-label={c.up || c.done ? c.icon : "Hidden card"}>
            <span className="mface back" aria-hidden="true" />
            <span className="mface front" aria-hidden="true">{c.icon}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Reflex ---------------- */
export function Reflex({ onFinish }: GameProps) {
  const [phase, setPhase] = useState<"wait" | "go" | "early" | "hit">("wait");
  const [times, setTimes] = useState<number[]>([]);
  const goAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [last, setLast] = useState<number | null>(null);

  const schedule = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { goAt.current = now(); setPhase("go"); }, 1100 + rand(2400));
  };
  const arm = () => { setPhase("wait"); schedule(); };
  useEffect(() => {
    schedule();
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, []);

  const tap = () => {
    if (phase === "wait") { if (timer.current) clearTimeout(timer.current); setPhase("early"); return; }
    if (phase === "early" || phase === "hit") { arm(); return; }
    const ms = Math.round(now() - goAt.current);
    const next = [...times, ms];
    setTimes(next); setLast(ms); setPhase("hit");
    if (next.length === 5) setTimeout(() => onFinish({ avgMs: next.reduce((a, b) => a + b, 0) / 5, rounds: 5 }), 700);
  };

  const label = phase === "wait" ? "Wait for gold…" : phase === "go" ? "TAP!" : phase === "early" ? "Too soon! Tap to retry" : `${last} ms · tap for next`;
  return (
    <div className="g-wrap">
      <div className="g-hud"><span>Round <b className="num">{Math.min(times.length + 1, 5)}</b>/5</span><span>{times.length ? <>Avg <b className="num">{Math.round(times.reduce((a, b) => a + b, 0) / times.length)}</b> ms</> : "Tap as fast as you can"}</span></div>
      <button type="button" className={"reflex-pad " + phase} onPointerDown={tap} aria-live="polite">
        <span className="reflex-cup" aria-hidden="true">☕</span>
        <b>{label}</b>
      </button>
      <div className="reflex-dots" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < times.length ? "on" : ""} />)}</div>
    </div>
  );
}

/* ---------------- Word scramble ---------------- */
const WORDS = ["CAMPAIGN", "BUDGET", "CLIENT", "BRAND", "CREATIVE", "MEETING", "DEADLINE", "COFFEE", "LAPTOP", "PITCH", "REPORT", "ADVERT", "INSIGHT", "TARGET", "CONTENT", "STRATEGY", "PAYROLL", "HOLIDAY", "PRINTER", "MARKETING", "ANALYTICS", "AUDIENCE", "LAUNCH", "SLOGAN", "FUNNEL", "PIXEL", "DESIGN", "DIGITAL", "SOCIAL", "CLICKS", "REELS", "STORY", "INVOICE", "OFFICE", "WEEKEND"];
function scramble(w: string) {
  let s = w;
  for (let i = 0; i < 8 && s === w; i++) s = shuffle(w.split("")).join("");
  return s;
}

export function Scramble({ onFinish }: GameProps) {
  const queue = useMemo(() => shuffle(WORDS), []);
  const [i, setI] = useState(0);
  const [mixed, setMixed] = useState(() => scramble(queue[0]));
  const [guess, setGuess] = useState("");
  const [solved, setSolved] = useState(0);
  const [flash, setFlash] = useState<"" | "ok" | "bad">("");
  const solvedRef = useRef(0);
  const left = useCountdown(60, () => onFinish({ solved: solvedRef.current }));
  const input = useRef<HTMLInputElement>(null);

  const next = (k: number) => { const n = (k + 1) % queue.length; setI(n); setMixed(scramble(queue[n])); setGuess(""); input.current?.focus(); };
  const submit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (guess.trim().toUpperCase() === queue[i]) {
      solvedRef.current += 1; setSolved(solvedRef.current); setFlash("ok"); next(i);
    } else { setFlash("bad"); }
    setTimeout(() => setFlash(""), 350);
  };

  return (
    <div className="g-wrap">
      <TimeBar left={left} total={60} />
      <div className="g-hud"><span><b className="num">{solved}</b> solved</span><span className="muted">Hint: starts with {queue[i][0]}</span></div>
      <div className={"scramble-tiles " + flash} aria-label={`Scrambled: ${mixed}`}>
        {mixed.split("").map((ch, k) => <span key={`${i}-${k}`} style={{ "--k": k } as React.CSSProperties}>{ch}</span>)}
      </div>
      <form onSubmit={submit} className="scramble-form">
        <input ref={input} autoFocus value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Type the word" autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-label="Your answer" />
        <button type="submit" className="btn primary">Check</button>
        <button type="button" className="btn" onClick={() => next(i)}>Skip</button>
      </form>
    </div>
  );
}

/* ---------------- Quick maths ---------------- */
type Sum = { q: string; a: number; options: number[] };
function makeSum(level: number): Sum {
  const op = rand(level > 6 ? 3 : 2);
  let x = 2 + rand(8 + level * 2), y = 2 + rand(8 + level * 2), a: number, q: string;
  if (op === 0) { a = x + y; q = `${x} + ${y}`; }
  else if (op === 1) { if (y > x) [x, y] = [y, x]; a = x - y; q = `${x} − ${y}`; }
  else { x = 2 + rand(9); y = 2 + rand(9); a = x * y; q = `${x} × ${y}`; }
  const opts = new Set([a]);
  while (opts.size < 4) opts.add(Math.max(0, a + (rand(2) ? 1 : -1) * (1 + rand(6))));
  return { q, a, options: shuffle([...opts]) };
}

export function Maths({ onFinish }: GameProps) {
  const [sum, setSum] = useState<Sum>(() => makeSum(0));
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [flash, setFlash] = useState<"" | "ok" | "bad">("");
  const score = useRef({ correct: 0, wrong: 0 });
  const left = useCountdown(60, () => onFinish({ ...score.current }));

  const pick = (n: number) => {
    if (n === sum.a) { score.current.correct += 1; setCorrect(score.current.correct); setFlash("ok"); setSum(makeSum(score.current.correct)); }
    else { score.current.wrong += 1; setWrong(score.current.wrong); setFlash("bad"); }
    setTimeout(() => setFlash(""), 300);
  };

  return (
    <div className="g-wrap">
      <TimeBar left={left} total={60} />
      <div className="g-hud"><span><b className="num">{correct}</b> right</span><span><b className="num">{wrong}</b> wrong</span></div>
      <div className={"maths-q num " + flash}>{sum.q} = ?</div>
      <div className="maths-opts">
        {sum.options.map((o) => <button key={`${sum.q}-${o}`} type="button" className="maths-opt num" onClick={() => pick(o)}>{o}</button>)}
      </div>
    </div>
  );
}

/* ---------------- Pattern ---------------- */
const PADS = ["#FCB912", "#1F3465", "#2B8C78", "#D0533F"];

export function Pattern({ onFinish }: GameProps) {
  const [seq, setSeq] = useState<number[]>(() => [rand(4)]);
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [pos, setPos] = useState(0);
  const [msg, setMsg] = useState("Watch…");

  useEffect(() => {
    let cancelled = false;
    const play = async () => {
      setShowing(true); setMsg("Watch…");
      await new Promise((r) => setTimeout(r, 600));
      for (const p of seq) {
        if (cancelled) return;
        setLit(p); await new Promise((r) => setTimeout(r, Math.max(260, 520 - seq.length * 15)));
        setLit(null); await new Promise((r) => setTimeout(r, 160));
      }
      if (!cancelled) { setShowing(false); setPos(0); setMsg("Your turn"); }
    };
    play();
    return () => { cancelled = true; };
  }, [seq]);

  const press = (p: number) => {
    if (showing) return;
    setLit(p); setTimeout(() => setLit(null), 180);
    if (p !== seq[pos]) { setShowing(true); setMsg("Oops!"); setTimeout(() => onFinish({ level: seq.length - 1 }), 600); return; }
    if (pos + 1 === seq.length) { setShowing(true); setMsg("Nice!"); setTimeout(() => setSeq((s) => [...s, rand(4)]), 500); }
    else setPos(pos + 1);
  };

  return (
    <div className="g-wrap">
      <div className="g-hud"><span>Level <b className="num">{seq.length}</b></span><span>{msg}</span></div>
      <div className="pattern-grid">
        {PADS.map((c, i) => (
          <button key={i} type="button" className={"pattern-pad" + (lit === i ? " lit" : "")} style={{ "--pc": c } as React.CSSProperties} onClick={() => press(i)} disabled={showing} aria-label={`Tile ${i + 1}`} />
        ))}
      </div>
    </div>
  );
}

export const GAME_COMPONENTS = { memory: Memory, reflex: Reflex, scramble: Scramble, maths: Maths, pattern: Pattern };
