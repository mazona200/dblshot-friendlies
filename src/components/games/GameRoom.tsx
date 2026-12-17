"use client";

import { buzz } from "@/lib/native";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveGameScore } from "@/app/actions";
import { GAMES, type GameId, type Metrics } from "@/lib/games";
import { GAME_COMPONENTS } from "./Games";
import { emitToast } from "../toast";

type GameCard = { id: GameId; best: string | null; playsToday: number };
type Result = Awaited<ReturnType<typeof saveGameScore>>;

/** Game lobby: today's pick, game cards, and a focused stage to play in. */
export function GameRoom({ games, pick, scoringLeft }: { games: GameCard[]; pick: GameId; scoringLeft: number }) {
  const router = useRouter();
  const stage = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState<GameId | null>(null);
  const [phase, setPhase] = useState<"intro" | "play" | "saving" | "result">("intro");
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  const open = (id: GameId) => { setActive(id); setPhase("intro"); setResult(null); stage.current?.showModal(); };
  const close = () => { stage.current?.close(); };
  useEffect(() => {
    const d = stage.current;
    if (!d) return;
    const onClose = () => { setActive(null); setPhase("intro"); };
    d.addEventListener("close", onClose);
    return () => d.removeEventListener("close", onClose);
  }, []);

  const finish = async (m: Metrics) => {
    if (!active) return;
    setPhase("saving");
    const r = await saveGameScore(active, m).catch(() => ({ error: "Couldn't save your score. Check your connection." }));
    setResult(r);
    setPhase("result");
    if (r?.error) emitToast(r);
    router.refresh();
  };

  const featured = games.find((g) => g.id === pick)!;
  const Game = active ? GAME_COMPONENTS[active] : null;
  const meta = active ? GAMES[active] : null;

  return (
    <>
      <button type="button" className="g-featured" style={{ "--gc": GAMES[pick].color } as React.CSSProperties} onClick={() => open(pick)}>
        <span className="g-featured-tag">Today&apos;s pick · double points</span>
        <span className="g-featured-emoji" aria-hidden="true">{GAMES[pick].emoji}</span>
        <span className="g-featured-text">
          <b>{GAMES[pick].name}</b>
          <span>{GAMES[pick].blurb}</span>
          <small>{featured.best ? `Your best: ${featured.best}` : "You haven't played this yet"} · {GAMES[pick].time}</small>
        </span>
        <span className="g-featured-play" aria-hidden="true">Play →</span>
      </button>

      <div className="g-grid">
        {games.filter((g) => g.id !== pick).map((g) => (
          <button key={g.id} type="button" className="g-card" style={{ "--gc": GAMES[g.id].color } as React.CSSProperties} onClick={() => open(g.id)}>
            <span className="g-card-emoji" aria-hidden="true">{GAMES[g.id].emoji}</span>
            <b>{GAMES[g.id].name}</b>
            <span className="g-card-blurb">{GAMES[g.id].blurb}</span>
            <span className="g-card-foot">
              <small>{g.best ? `Best: ${g.best}` : "New"}</small>
              <small>{GAMES[g.id].time}</small>
            </span>
          </button>
        ))}
      </div>
      <p className="hint">{scoringLeft > 0 ? `${scoringLeft} more ${scoringLeft === 1 ? "game earns" : "games earn"} points today. Play as much as you like after that.` : "You've earned all of today's game points. Keep playing for fun!"}</p>

      <dialog ref={stage} className="stage" aria-label={meta ? meta.name : "Game"} style={meta ? ({ "--gc": meta.color } as React.CSSProperties) : undefined}>
        {meta && Game ? (
          <div className="stage-in">
            <header className="stage-head">
              <span className="stage-title"><span aria-hidden="true">{meta.emoji}</span> {meta.name}{active === pick ? <span className="pill s-info">×2 today</span> : null}</span>
              <button type="button" className="sheet-close" onClick={close} aria-label="Close game">×</button>
            </header>

            {phase === "intro" ? (
              <div className="stage-intro">
                <div className="stage-emoji" aria-hidden="true">{meta.emoji}</div>
                <h2>{meta.name}</h2>
                <p className="muted">{meta.blurb}</p>
                <span className="muted">{meta.time}{games.find((g) => g.id === active)?.best ? ` · your best ${games.find((g) => g.id === active)?.best}` : ""}</span>
                <button type="button" className="btn primary" autoFocus onClick={() => { setRound((r) => r + 1); setPhase("play"); }}>Start <span className="arr" aria-hidden="true">→</span></button>
              </div>
            ) : null}

            {phase === "play" ? <Game key={round} onFinish={finish} /> : null}

            {phase === "saving" ? <div className="stage-intro"><div className="scan-spinner" aria-hidden="true" /><p>Saving your score…</p></div> : null}

            {phase === "result" && result ? (
              <div className="stage-intro stage-result">
                {result.points ? <div className="confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ "--i": i } as React.CSSProperties} />)}</div> : null}
                <div className="stage-emoji" aria-hidden="true">{result.error ? "😅" : result.best ? "🏆" : "🎉"}</div>
                <h2>{result.error ? "Hmm" : result.best ? "New personal best!" : "Nice one!"}</h2>
                {result.label ? <p className="stage-score num">{result.label}</p> : null}
                <p className="muted">{result.error ?? result.ok}</p>
                <div className="row-wrap" style={{ justifyContent: "center" }}>
                  <button type="button" className="btn primary" onClick={() => { setRound((r) => r + 1); setResult(null); setPhase("play"); }}>Play again</button>
                  <button type="button" className="btn" onClick={close}>Back to break room</button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </dialog>
    </>
  );
}

const BREAK_KEY = "break-end";
const BREAK_OPTIONS = [30, 15, 5] as const;

/**
 * Break countdown: 30 minutes by default, or a quick 15 or 5.
 * It keeps running if you leave the page or reopen the app, and buzzes when time is up.
 */
export function BreakTimer() {
  const [mins, setMins] = useState<number>(30);
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState<number>(0);

  // Pick up a break that was started earlier (another page, or before the app was closed).
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(BREAK_KEY) ?? "null") as { end: number; mins: number } | null;
        if (saved && saved.end > Date.now()) { setMins(saved.mins); setEnd(saved.end); }
        else localStorage.removeItem(BREAK_KEY);
      } catch {}
      setNow(Date.now());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (end === null) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= end) {
        clearInterval(id);
        setEnd(null);
        try { localStorage.removeItem(BREAK_KEY); } catch {}
        buzz("success");
        emitToast({ ok: "Break's over. Back to it, you've got this!" });
      }
    }, 500);
    return () => clearInterval(id);
  }, [end]);

  const total = mins * 60;
  const running = end !== null;
  const left = running ? Math.max(0, Math.round((end - now) / 1000)) : total;
  const pct = ((total - left) / total) * 100;
  const backAt = running ? new Date(end).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Cairo" }) : null;

  function start() {
    const e = Date.now() + total * 1000;
    setNow(Date.now());
    setEnd(e);
    try { localStorage.setItem(BREAK_KEY, JSON.stringify({ end: e, mins })); } catch {}
    buzz("tap");
  }
  function stop() {
    setEnd(null);
    try { localStorage.removeItem(BREAK_KEY); } catch {}
  }

  return (
    <div className="break-timer">
      <div className="bt-ring" style={{ "--p": `${pct}%` } as React.CSSProperties}>
        <span className="num">{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
      </div>
      <div className="bt-text">
        <b>{running ? "Enjoy your break" : `Take ${mins}`}</b>
        <span>{running ? `Back at ${backAt}. Play a round, hunt a clue, or just stretch.` : `Start a ${mins}-minute timer, then get back fresh.`}</span>
        {!running ? (
          <div className="bt-opts" role="group" aria-label="Break length">
            {BREAK_OPTIONS.map((m) => (
              <button key={m} type="button" className="chip" aria-pressed={mins === m} onClick={() => setMins(m)}>{m} min</button>
            ))}
          </div>
        ) : null}
        <div>
          {running ? (
            <button type="button" className="btn sm" onClick={stop}>End break early</button>
          ) : (
            <button type="button" className="btn sm bt-start" onClick={start}>Start {mins}-minute break</button>
          )}
        </div>
      </div>
    </div>
  );
}
