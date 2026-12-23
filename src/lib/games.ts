// Break room games: catalog, daily pick, and server-side scoring (shared by client and server).

export const GAMES = {
  memory:   { name: "Memory match",  emoji: "🃏", blurb: "Flip cards and find all 8 office pairs.",          time: "~1 min", color: "#1F3465" },
  reflex:   { name: "Reflex",        emoji: "⚡", blurb: "Tap the moment the cup turns gold. 5 rounds.",      time: "30 sec", color: "#E0A100" },
  scramble: { name: "Word scramble", emoji: "🔤", blurb: "Unscramble agency words before time runs out.",     time: "60 sec", color: "#2B8C78" },
  maths:    { name: "Quick maths",   emoji: "➗", blurb: "Answer as many sums as you can in 60 seconds.",     time: "60 sec", color: "#D0533F" },
  pattern:  { name: "Pattern",       emoji: "🟨", blurb: "Watch the tiles light up, then repeat the pattern.", time: "~1 min", color: "#7A5BA6" },
  merge:    { name: "2048",          emoji: "🔢", blurb: "Slide the tiles. Equal numbers join and double.",   time: "2-5 min", color: "#C77700" },
  snake:    { name: "Snake",         emoji: "🐍", blurb: "Collect the coffees and don't bite yourself.",      time: "~1 min", color: "#3E8E41" },
  tower:    { name: "Tower",         emoji: "🏗️", blurb: "Drop each floor on the last one. How high can you go?", time: "~1 min", color: "#3B6FD4" },
  rush:     { name: "Coffee rush",   emoji: "☕", blurb: "Grab the coffees. Don't open the emails!",          time: "30 sec", color: "#8A5A3C" },
  shade:    { name: "Odd shade",     emoji: "🎨", blurb: "Spot the tile with a slightly different colour.",   time: "45 sec", color: "#C2447E" },
  clash:    { name: "Colour clash",  emoji: "🚦", blurb: "Tap the colour of the letters, not the word.",      time: "45 sec", color: "#17869B" },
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
    case "merge": {
      const score = n("score"), tile = n("tile"), p = Math.log2(tile);
      // At least the joins this tile needs, at most a full board of tiles this size.
      if (!(Number.isInteger(p) && p >= 2 && p <= 17 && score % 4 === 0 && score >= (p - 2) * tile && score <= 16 * (p - 1) * tile)) return null;
      return { score, points: clamp((p - 6) * 3, 2, 15), label: `${score} · top tile ${tile}` };
    }
    case "snake": {
      const eaten = n("eaten");
      if (!(Number.isInteger(eaten) && eaten >= 0 && eaten <= 166)) return null;
      return { score: eaten, points: clamp(2 + Math.round(eaten * 0.6), 2, 15), label: count(eaten, "coffee") };
    }
    case "tower": {
      const floors = n("floors");
      if (!(Number.isInteger(floors) && floors >= 0 && floors <= 300)) return null;
      return { score: floors, points: clamp(Math.round(floors * 0.7), 2, 15), label: count(floors, "floor") };
    }
    case "rush": {
      const cups = n("cups"), mails = n("mails");
      if (!(cups >= 0 && cups <= 75 && mails >= 0 && mails <= 75)) return null;
      const score = Math.max(0, cups - mails * 2);
      return { score, points: clamp(Math.round(score / 3), 2, 15), label: `${count(cups, "coffee")} · ${count(mails, "email")}` };
    }
    case "shade": {
      const found = n("found"), wrong = n("wrong");
      if (!(found >= 0 && found <= 120 && wrong >= 0 && wrong <= 400)) return null;
      const score = Math.max(0, found - wrong);
      return { score, points: clamp(Math.round(score * 0.6), 2, 15), label: `${found} found · ${wrong} wrong` };
    }
    case "clash": {
      const correct = n("correct"), wrong = n("wrong");
      if (!(correct >= 0 && correct <= 130 && wrong >= 0 && wrong <= 400)) return null;
      const score = Math.max(0, correct - wrong * 2);
      return { score, points: clamp(Math.round(score * 0.45), 2, 15), label: `${correct} right · ${wrong} wrong` };
    }
  }
}

/** "1 coffee", "2 coffees" */
export const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Formats a stored score for display. */
export function formatScore(game: GameId, score: number) {
  if (game === "reflex") return `${1000 - score} ms`;
  if (game === "scramble") return `${score / 100} words`;
  if (game === "maths") return `${Math.round(score / 100)} pts`;
  if (game === "pattern") return `Level ${score / 100}`;
  if (game === "snake") return `${score} ☕`;
  if (game === "tower") return count(score, "floor");
  if (game === "rush" || game === "shade" || game === "clash") return `${score} pts`;
  return `${score}`;
}
