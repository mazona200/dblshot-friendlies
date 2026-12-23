import { useCallback, useEffect, useRef, useState } from "react";
import { buzz } from "@/lib/native";
import { dropFloor, KEY_DIR, OPPOSITE, slide, SNAKE_SIZE, snakeDelay, snakeStep, spawn, stuck, swing, type Dir, type Floor, type Snake as SnakeState, type Tile } from "@/lib/game-logic";
import { now, rand, shuffle, TimeBar, useCountdown, type GameProps } from "./shared";

/** Arrow keys (or WASD) and swipes. A swipe counts as soon as the finger has moved far enough, so turns feel instant. */
function useSwipe(onDir: (d: Dir) => void) {
  const go = useRef(onDir);
  const from = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { go.current = onDir; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const d = KEY_DIR[e.key] ?? KEY_DIR[e.key.toLowerCase()];
      if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      go.current(d);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return {
    onPointerDown: (e: React.PointerEvent) => { from.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: React.PointerEvent) => {
      if (!from.current) return;
      const dx = e.clientX - from.current.x, dy = e.clientY - from.current.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      from.current = null;
      go.current(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    },
    onPointerUp: () => { from.current = null; },
    onPointerCancel: () => { from.current = null; },
  };
}

/* ---------------- 2048 ---------------- */
type Board = { tiles: Tile[]; score: number; next: number; over: boolean };
const freshBoard = (): Board => ({ tiles: spawn(spawn([], 1), 2), score: 0, next: 3, over: false });

export function Merge({ onFinish }: GameProps) {
  const [b, setB] = useState<Board>(freshBoard);
  const sent = useRef(false);
  const top = Math.max(...b.tiles.map((t) => t.v));

  const finish = () => {
    if (sent.current) return;
    sent.current = true;
    onFinish({ score: b.score, tile: top });
  };
  const move = (d: Dir) => {
    if (b.over || sent.current) return;
    const r = slide(b.tiles, d);
    if (!r.moved) return;
    const tiles = spawn(r.tiles, b.next);
    const over = stuck(tiles), score = b.score + r.gained;
    setB({ tiles, score, next: b.next + 1, over });
    if (r.gained >= 64) buzz("tap");
    if (over) { sent.current = true; setTimeout(() => onFinish({ score, tile: Math.max(...tiles.map((t) => t.v)) }), 1100); }
  };
  const swipe = useSwipe(move);

  return (
    <div className="g-wrap">
      <div className="g-hud"><span>Score <b className="num">{b.score}</b></span><span>{b.over ? "No moves left" : <>Top tile <b className="num">{top}</b></>}</span></div>
      <div className={"merge-board" + (b.over ? " over" : "")} {...swipe} aria-label={`2048 board, score ${b.score}`}>
        {Array.from({ length: 16 }, (_, i) => <i key={i} aria-hidden="true" />)}
        {[...b.tiles].sort((x, y) => x.id - y.id).map((t) => (
          <span key={t.id} className="merge-tile" style={{ "--x": t.at % 4, "--y": Math.floor(t.at / 4) } as React.CSSProperties}>
            <b key={t.v} data-v={Math.min(t.v, 2048)} className={"num" + (t.merged ? " pop" : t.fresh ? " fresh" : "")}>{t.v}</b>
          </span>
        ))}
      </div>
      <div className="g-under"><span className="muted">Swipe or use the arrow keys</span><button type="button" className="btn sm" onClick={finish} disabled={b.over || !b.score}>Stop and save</button></div>
    </div>
  );
}

/* ---------------- Snake ---------------- */
const MID = Math.floor(SNAKE_SIZE / 2) * SNAKE_SIZE + Math.floor(SNAKE_SIZE / 2);
export function Snake({ onFinish }: GameProps) {
  const [s, setS] = useState<SnakeState>({ body: [MID, MID - 1, MID - 2], dir: "right", food: MID + 4, eaten: 0, dead: false });
  const [started, setStarted] = useState(false);
  const turns = useRef<Dir[]>([]); // quick double turns wait their turn instead of getting lost
  const done = useRef(onFinish);
  useEffect(() => { done.current = onFinish; });

  useEffect(() => {
    if (!started) return;
    if (s.dead) {
      buzz("error");
      const t = setTimeout(() => done.current({ eaten: s.eaten }), 900);
      return () => clearTimeout(t);
    }
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (document.hidden) { t = setTimeout(tick, 300); return; } // paused while another app is open
      let d = turns.current.shift();
      while (d && (d === s.dir || d === OPPOSITE[s.dir])) d = turns.current.shift();
      const next = snakeStep(s, d ?? s.dir);
      if (next.eaten > s.eaten) buzz("tap");
      setS(next);
    };
    t = setTimeout(tick, snakeDelay(s.eaten));
    return () => clearTimeout(t);
  }, [s, started]);

  const swipe = useSwipe((d) => {
    if (s.dead) return;
    if (!started && d === "left") return; // that way is its own body
    setStarted(true);
    if (turns.current.length < 2) turns.current.push(d);
  });
  const at = (c: number) => ({ "--x": c % SNAKE_SIZE, "--y": Math.floor(c / SNAKE_SIZE) }) as React.CSSProperties;

  return (
    <div className="g-wrap">
      <div className="g-hud"><span><b className="num">{s.eaten}</b> {s.eaten === 1 ? "coffee" : "coffees"}</span><span>{s.dead ? "Ouch!" : started ? "Don't bite yourself" : "Swipe or press an arrow to start"}</span></div>
      <div className={"snake-board" + (s.dead ? " dead" : "")} style={{ "--n": SNAKE_SIZE } as React.CSSProperties} {...swipe} aria-label={`Snake, ${s.eaten} coffees`}>
        {s.food >= 0 ? <span key={`f${s.food}`} className="snake-food" style={at(s.food)} aria-hidden="true">☕</span> : null}
        {s.body.map((c, i) => <span key={c} className={"snake-bit" + (i ? "" : " head")} data-dir={i ? undefined : s.dir} style={at(c)} aria-hidden="true" />)}
      </div>
    </div>
  );
}

/* ---------------- Tower ---------------- */
const BASE: Floor = { x: 22, w: 56 };
export function Tower({ onFinish }: GameProps) {
  const [floors, setFloors] = useState<Floor[]>([BASE]);
  const [flash, setFlash] = useState<{ n: number; perfect: boolean } | null>(null);
  const [falling, setFalling] = useState<Floor | null>(null);
  const mover = useRef<HTMLSpanElement>(null);
  const x = useRef(0);
  const over = useRef(false);
  const built = floors.length - 1, top = floors[built];

  useEffect(() => {
    if (falling) return;
    const t0 = now();
    let f = 0;
    const step = () => {
      x.current = swing(now() - t0, top.w, built);
      if (mover.current) mover.current.style.left = `${x.current}%`;
      f = requestAnimationFrame(step);
    };
    f = requestAnimationFrame(step);
    return () => cancelAnimationFrame(f);
  }, [built, top.w, falling]);

  const drop = useCallback(() => {
    if (over.current) return;
    const r = dropFloor(top, x.current);
    if (!r) {
      over.current = true;
      buzz("error");
      setFalling({ x: x.current, w: top.w });
      setTimeout(() => onFinish({ floors: built }), 900);
      return;
    }
    if (r.perfect) buzz("tap");
    setFlash({ n: built + 1, perfect: r.perfect });
    setFloors((fs) => [...fs, r.floor]);
  }, [top, built, onFinish]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.key === " " || e.key === "Enter") && !e.repeat && !(e.target as HTMLElement).closest?.(".stage-head")) { e.preventDefault(); drop(); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [drop]);

  const lift = Math.max(0, built - 6);
  const colour = (n: number) => `hsl(${(222 + n * 11) % 360} 62% 56%)`;
  return (
    <div className="g-wrap">
      <div className="g-hud"><span><b className="num">{built}</b> {built === 1 ? "floor" : "floors"}</span><span>{falling ? "Missed!" : flash?.perfect ? "Perfect! ✨" : "Tap to drop the floor"}</span></div>
      <button type="button" className="tower" onPointerDown={drop} aria-label={`Drop the floor. ${built} floors so far.`}>
        <span className="tower-in" style={{ transform: `translateY(calc(var(--fh) * ${lift}))` }}>
          {floors.map((f, i) => i < lift - 2 ? null : (
            <span key={i} className={"tower-floor" + (flash?.perfect && flash.n === i ? " perfect" : "")} style={{ left: `${f.x}%`, width: `${f.w}%`, bottom: `calc(var(--fh) * ${i})`, background: colour(i) }} />
          ))}
          {falling ? <span className="tower-floor falling" style={{ left: `${falling.x}%`, width: `${falling.w}%`, bottom: `calc(var(--fh) * ${built + 1})`, background: colour(built + 1) }} />
            : <span ref={mover} className="tower-floor" style={{ width: `${top.w}%`, bottom: `calc(var(--fh) * ${built + 1})`, background: colour(built + 1) }} />}
        </span>
      </button>
    </div>
  );
}

/* ---------------- Coffee rush ---------------- */
type Pop = { id: number; kind: "cup" | "mail"; until: number };
type Spot = { pop: Pop | null; hit: "" | "good" | "bad" };
export function Rush({ onFinish }: GameProps) {
  const [spots, setSpots] = useState<Spot[]>(() => Array.from({ length: 9 }, () => ({ pop: null, hit: "" })));
  const [cups, setCups] = useState(0);
  const [mails, setMails] = useState(0);
  const score = useRef({ cups: 0, mails: 0 });
  const left = useCountdown(30, () => onFinish({ ...score.current }));

  useEffect(() => {
    const t0 = now();
    let id = 0, due = t0 + 300;
    const loop = setInterval(() => {
      const t = now(), pace = Math.min(1, (t - t0) / 30000);
      const add = t >= due;
      if (add) due = t + 620 - pace * 260;
      const at = rand(9), kind = rand(100) < 24 ? "mail" : "cup";
      const pop: Pop = { id: ++id, kind, until: t + 1250 - pace * 450 };
      setSpots((xs) => {
        const next = xs.map((s) => (s.pop && s.pop.until <= t ? { ...s, pop: null } : s));
        const free = next.map((s, i) => (s.pop ? -1 : i)).filter((i) => i >= 0);
        if (add && free.length) next[free[at % free.length]] = { pop, hit: "" };
        return next;
      });
    }, 90);
    return () => clearInterval(loop);
  }, []);

  const tap = (i: number) => {
    const p = spots[i].pop;
    if (!p || left === 0) return;
    const good = p.kind === "cup";
    if (good) { score.current.cups += 1; setCups(score.current.cups); buzz("tap"); }
    else { score.current.mails += 1; setMails(score.current.mails); buzz("error"); }
    setSpots((xs) => xs.map((s, k) => (k === i ? { pop: null, hit: good ? "good" : "bad" } : s)));
    setTimeout(() => setSpots((xs) => xs.map((s, k) => (k === i ? { ...s, hit: "" } : s))), 220);
  };

  return (
    <div className="g-wrap">
      <TimeBar left={left} total={30} />
      <div className="g-hud"><span><b className="num">{cups}</b> {cups === 1 ? "coffee" : "coffees"}</span><span><b className="num">{mails}</b> {mails === 1 ? "email" : "emails"} opened</span></div>
      <div className="rush-grid">
        {spots.map((s, i) => (
          <button key={i} type="button" className={"rush-spot " + s.hit} onPointerDown={() => tap(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tap(i); } }} aria-label={s.pop ? (s.pop.kind === "cup" ? "Coffee" : "Email") : "Empty"}>
            {s.pop ? <span key={s.pop.id} aria-hidden="true">{s.pop.kind === "cup" ? "☕" : "📧"}</span> : null}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Odd shade ---------------- */
type Shades = { n: number; odd: number; base: string; diff: string; key: number };
function makeShades(level: number): Shades {
  const n = Math.min(7, 2 + Math.floor(level / 3));
  const h = rand(360), s = 55 + rand(25), l = 48 + rand(14);
  const gap = Math.max(3.5, 20 - level * 0.8) * (rand(2) ? 1 : -1);
  return { n, odd: rand(n * n), base: `hsl(${h} ${s}% ${l}%)`, diff: `hsl(${h} ${s}% ${l + gap}%)`, key: level };
}
export function Shade({ onFinish }: GameProps) {
  const [g, setG] = useState<Shades>(() => makeShades(0));
  const [found, setFound] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [bad, setBad] = useState(false);
  const score = useRef({ found: 0, wrong: 0 });
  const left = useCountdown(45, () => onFinish({ ...score.current }));
  const pick = (i: number) => {
    if (left === 0) return;
    if (i === g.odd) { score.current.found += 1; setFound(score.current.found); setG(makeShades(score.current.found)); buzz("tap"); return; }
    score.current.wrong += 1; setWrong(score.current.wrong); setBad(true); setTimeout(() => setBad(false), 300);
  };
  return (
    <div className="g-wrap">
      <TimeBar left={left} total={45} />
      <div className="g-hud"><span><b className="num">{found}</b> found</span><span><b className="num">{wrong}</b> wrong</span></div>
      <div key={g.key} className={"shade-grid" + (bad ? " bad" : "")} style={{ gridTemplateColumns: `repeat(${g.n}, minmax(0, 1fr))` }}>
        {Array.from({ length: g.n * g.n }, (_, i) => <button key={i} type="button" style={{ background: i === g.odd ? g.diff : g.base }} onClick={() => pick(i)} aria-label={`Tile ${i + 1}`} />)}
      </div>
    </div>
  );
}

/* ---------------- Colour clash ---------------- */
const INKS = [["Red", "#FF6B5E"], ["Blue", "#5AA9FF"], ["Green", "#4CD38A"], ["Yellow", "#FFD23F"]] as const;
type Clash = { word: number; ink: number; order: number[]; key: number };
function makeClash(key: number, last = -1): Clash {
  let ink = rand(4);
  while (ink === last) ink = rand(4);
  const word = rand(5) === 0 ? ink : (ink + 1 + rand(3)) % 4; // now and then they match, to keep you honest
  return { word, ink, order: shuffle([0, 1, 2, 3]), key };
}
export function Clash({ onFinish }: GameProps) {
  const [q, setQ] = useState<Clash>(() => makeClash(0));
  const [flash, setFlash] = useState<"" | "ok" | "bad">("");
  const [right, setRight] = useState(0);
  const [wrong, setWrong] = useState(0);
  const score = useRef({ correct: 0, wrong: 0 });
  const left = useCountdown(45, () => onFinish({ ...score.current }));
  const pick = (i: number) => {
    if (left === 0) return;
    if (i === q.ink) { score.current.correct += 1; setRight(score.current.correct); setFlash("ok"); buzz("tap"); }
    else { score.current.wrong += 1; setWrong(score.current.wrong); setFlash("bad"); buzz("error"); }
    setQ(makeClash(q.key + 1, q.ink));
    setTimeout(() => setFlash(""), 250);
  };
  return (
    <div className="g-wrap">
      <TimeBar left={left} total={45} />
      <div className="g-hud"><span><b className="num">{right}</b> right</span><span><b className="num">{wrong}</b> wrong</span></div>
      <div className={"clash-word " + flash}><small>What colour are the letters?</small><b key={q.key} style={{ color: INKS[q.ink][1] }}>{INKS[q.word][0]}</b></div>
      <div className="maths-opts">{q.order.map((i) => <button key={`${q.key}-${i}`} type="button" className="maths-opt" onClick={() => pick(i)}>{INKS[i][0]}</button>)}</div>
    </div>
  );
}
