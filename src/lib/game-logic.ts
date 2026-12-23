// Rules of the break room games that don't need a screen, so they can be tested on their own.

export type Dir = "up" | "down" | "left" | "right";
export const KEY_DIR: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right" };

/* ---------------- 2048 ---------------- */
export type Tile = { id: number; v: number; at: number; merged?: boolean; fresh?: boolean };

/** Slides every tile one way on the 4×4 board. Equal neighbours join once per move. */
export function slide(tiles: Tile[], dir: Dir): { tiles: Tile[]; gained: number; moved: boolean } {
  const out: Tile[] = [];
  let gained = 0, moved = false;
  const byCell = new Map(tiles.map((t) => [t.at, t]));
  for (let line = 0; line < 4; line++) {
    const cells = [0, 1, 2, 3].map((i) => {
      const k = dir === "left" || dir === "up" ? i : 3 - i;
      return dir === "left" || dir === "right" ? line * 4 + k : k * 4 + line;
    });
    let to = 0, last: Tile | null = null;
    for (const c of cells) {
      const t = byCell.get(c);
      if (!t) continue;
      if (last && last.v === t.v && !last.merged) {
        last.v *= 2; last.merged = true; gained += last.v; moved = true;
      } else {
        last = { id: t.id, v: t.v, at: cells[to++] };
        if (last.at !== t.at) moved = true;
        out.push(last);
      }
    }
  }
  return { tiles: out, gained, moved };
}

/** Adds a 2 (or sometimes a 4) on a random empty cell. */
export function spawn(tiles: Tile[], id: number, random: () => number = Math.random): Tile[] {
  const free = Array.from({ length: 16 }, (_, i) => i).filter((i) => !tiles.some((t) => t.at === i));
  if (!free.length) return tiles;
  return [...tiles, { id, v: random() < 0.9 ? 2 : 4, at: free[Math.floor(random() * free.length)], fresh: true }];
}
export const stuck = (tiles: Tile[]) => tiles.length === 16 && (["up", "left"] as Dir[]).every((d) => !slide(tiles, d).moved);

/* ---------------- Snake ---------------- */
export const SNAKE_SIZE = 13;
export type Snake = { body: number[]; dir: Dir; food: number; eaten: number; dead: boolean };
export const OPPOSITE: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" };

/** One step. Going off an edge comes back on the other side; only biting yourself ends the game. */
export function snakeStep(s: Snake, dir: Dir, random: () => number = Math.random): Snake {
  const N = SNAKE_SIZE, head = s.body[0];
  let x = head % N, y = Math.floor(head / N);
  if (dir === "left") x = (x + N - 1) % N; else if (dir === "right") x = (x + 1) % N;
  else if (dir === "up") y = (y + N - 1) % N; else y = (y + 1) % N;
  const next = y * N + x, ate = next === s.food;
  const rest = ate ? s.body : s.body.slice(0, -1); // the tail moves away, so its cell is safe
  if (rest.includes(next)) return { ...s, dir, dead: true };
  const body = [next, ...rest];
  if (!ate) return { ...s, body, dir };
  const free = Array.from({ length: N * N }, (_, i) => i).filter((i) => !body.includes(i));
  return { body, dir, eaten: s.eaten + 1, food: free.length ? free[Math.floor(random() * free.length)] : -1, dead: !free.length };
}
export const snakeDelay = (eaten: number) => Math.max(85, 190 - eaten * 4);

/* ---------------- Tower ---------------- */
export type Floor = { x: number; w: number };
/** Drops a floor on the one below (0–100 wide). Close enough counts as perfect; missing it returns null. */
export function dropFloor(below: Floor, x: number): { floor: Floor; perfect: boolean } | null {
  if (Math.abs(x - below.x) <= 1.6) return { floor: { ...below }, perfect: true };
  const left = Math.max(x, below.x), right = Math.min(x, below.x) + below.w;
  return right - left < 0.8 ? null : { floor: { x: left, w: right - left }, perfect: false };
}
/** Where the moving floor is after `ms`: back and forth across the board, faster as the tower grows. */
export function swing(ms: number, w: number, floors: number): number {
  const span = 100 - w, speed = Math.min(125, 48 + floors * 2.4);
  const d = ((ms / 1000) * speed) % (span * 2);
  const p = d <= span ? d : span * 2 - d;
  return floors % 2 ? span - p : p;
}
