// Break room games: catalog, daily pick, and server-side scoring (shared by client and server).

export const GAMES = {
  memory:   { name: "Memory match",  emoji: "🃏", blurb: "Flip cards and find all 8 office pairs.",          time: "~1 min", color: "#1F3465" },
  reflex:   { name: "Reflex",        emoji: "⚡", blurb: "Tap the moment the cup turns gold. 5 rounds.",      time: "30 sec", color: "#E0A100" },
  scramble: { name: "Word scramble", emoji: "🔤", blurb: "Unscramble agency words before time runs out.",     time: "60 sec", color: "#2B8C78" },
  maths:    { name: "Quick maths",   emoji: "➗", blurb: "Answer as many sums as you can in 60 seconds.",     time: "60 sec", color: "#D0533F" },
  pattern:  { name: "Pattern",       emoji: "🟨", blurb: "Watch the tiles light up, then repeat the pattern.", time: "~1 min", color: "#7A5BA6" },
} as const;
export type GameId = keyof typeof GAMES;
export const GAME_IDS = Object.keys(GAMES) as GameId[];
export const isGame = (g: unknown): g is GameId => typeof g === "string" && g in GAMES;

/** Games that earn points per day (more can be played for fun). */
export const SCORING_GAMES_PER_DAY = 5;

/** One game a day gives double points. Same for everyone, changes at midnight Cairo time. */
export function dailyPick(day: string): GameId {
  const n = day.split("-").reduce((a, x) => a * 31 + Number(x), 7);
  return GAME_IDS[Math.abs(n) % GAME_IDS.length];
}

export type Metrics = Record<string, number>;

/**
 * Turns what the browser reports into a score (higher is better) and points.
 * Returns null when the numbers are impossible, so tampered results are refused.
 */
export function scoreGame(game: GameId, m: Metrics): { score: number; points: number; label: string } | null {
  const n = (k: string) => (typeof m[k] === "number" && Number.isFinite(m[k]) ? m[k] : NaN);
  switch (game) {
    case "memory": {
      const moves = n("moves"), seconds = n("seconds");
      if (!(moves >= 8 && moves <= 400 && seconds >= 5 && seconds <= 3600)) return null;
      const score = Math.max(0, Math.round(1000 - moves * 15 - seconds * 4));
      return { score, points: clamp(Math.round(score / 60), 2, 15), label: `${moves} moves · ${seconds}s` };
    }
    case "reflex": {
      const avg = n("avgMs"), rounds = n("rounds");
      if (!(rounds === 5 && avg >= 120 && avg <= 3000)) return null;
      const score = Math.max(0, Math.round(1000 - avg));
      return { score, points: clamp(Math.round((600 - avg) / 25), 2, 15), label: `${Math.round(avg)} ms average` };
    }
    case "scramble": {
      const solved = n("solved");
      if (!(solved >= 0 && solved <= 40)) return null;
      return { score: solved * 100, points: clamp(2 + solved * 2, 2, 15), label: `${solved} words` };
    }
    case "maths": {
      const correct = n("correct"), wrong = n("wrong");
      if (!(correct >= 0 && correct <= 80 && wrong >= 0 && wrong <= 200)) return null;
      const score = Math.max(0, correct * 100 - wrong * 40);
      return { score, points: clamp(2 + correct - Math.floor(wrong / 2), 2, 15), label: `${correct} right · ${wrong} wrong` };
    }
    case "pattern": {
      const level = n("level");
      if (!(level >= 0 && level <= 40)) return null;
      return { score: level * 100, points: clamp(Math.round(level * 1.5), 2, 15), label: `Level ${level}` };
    }
  }
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Formats a stored score for display. */
export function formatScore(game: GameId, score: number) {
  if (game === "reflex") return `${1000 - score} ms`;
  if (game === "scramble") return `${score / 100} words`;
  if (game === "maths") return `${Math.round(score / 100)} pts`;
  if (game === "pattern") return `Level ${score / 100}`;
  return `${score}`;
}
