// Each person's look and home layout. Stored on users.prefs and shared by server and browser code.

export const CARDS = {
  today: "Weather & prayer",
  request: "New request",
  balance: "Leave balance",
  week: "This week",
  breakroom: "Break room",
  requests: "Your requests",
  inToday: "Who's in today",
  off: "Who's out",
  holidays: "Coming holidays",
  celebrate: "Birthdays & anniversaries",
  mood: "Mood check-in",
  quote: "Quote of the day",
} as const;
export type CardId = keyof typeof CARDS;
const CARD_IDS = Object.keys(CARDS) as CardId[];

export const THEMES = { light: "Light", dark: "Dark", auto: "Match my device" } as const;
export const ACCENTS = {
  gold: { label: "Dblshot gold", color: "#FCB912" },
  teal: { label: "Teal", color: "#1FA38A" },
  coral: { label: "Coral", color: "#F2705A" },
  violet: { label: "Violet", color: "#8B6CDB" },
  sky: { label: "Sky", color: "#3B8EF0" },
  rose: { label: "Rose", color: "#E35D8F" },
} as const;
export const BACKGROUNDS = { plain: "Plain", dots: "Dots", grid: "Grid", glow: "Soft glow", waves: "Waves" } as const;
export const TEXT_SIZES = { sm: "Small", md: "Normal", lg: "Large", xl: "Extra large" } as const;
export const DENSITIES = { comfy: "Roomy", compact: "Compact" } as const;
export const MOTIONS = { full: "Lively", calm: "Calm", off: "Off" } as const;
export const RADII = { round: "Rounded", soft: "Soft", sharp: "Sharp" } as const;

export type Prefs = {
  theme: keyof typeof THEMES;
  accent: keyof typeof ACCENTS;
  bg: keyof typeof BACKGROUNDS;
  text: keyof typeof TEXT_SIZES;
  density: keyof typeof DENSITIES;
  motion: keyof typeof MOTIONS;
  radius: keyof typeof RADII;
  nickname: string;
  left: CardId[];
  right: CardId[];
  hidden: CardId[];
  alerts: Alerts;
  /** Punch in automatically when the app opens at the office on a working morning. */
  autoPunch: boolean;
  /** Prayer times next to the weather on Home. */
  showPrayer: boolean;
  /** Marks prefs saved since auto punch-in became on by default (Dec 2026); older saves start with it on. */
  zone: true;
  /** Which design these choices were saved under. Older saves start on the light, gold one. */
  look: typeof LOOK;
};

/** Raise when a redesign should reset everyone's light/dark and colour choice once. */
export const LOOK = 4;

/** Which push notifications a person wants. */
export type Alerts = { prayer: boolean; punch: boolean; weather: boolean; team: boolean; weekly: boolean; news: boolean; quote: boolean };
export const ALERTS: Record<keyof Alerts, { label: string; hint: string }> = {
  punch: { label: "Punch reminders", hint: "If you haven't punched in by start time, or forget to punch out." },
  weather: { label: "Weather alerts", hint: "A morning heads-up on rain, storms, dust or very hot days." },
  prayer: { label: "Prayer times", hint: "A reminder shortly before each prayer (Cairo)." },
  team: { label: "Birthdays & anniversaries", hint: "A morning note when it's a teammate's birthday or work anniversary." },
  quote: { label: "Quote of the day", hint: "One short English quote each working day at lunchtime." },
  news: { label: "Daily news", hint: "Once each working day: new marketing, software and design stories." },
  weekly: { label: "Weekly team summary", hint: "Managers, HR and the CEO: who was late or missed punches last week, every Sunday." },
};

/** What an admin can turn off for the whole company in Settings: the personal kinds plus the ones people can't choose. */
export type CompanyAlert = keyof Alerts | "shame" | "cover" | "waiting" | "hunt" | "wishes";
export const COMPANY_ALERTS: Record<CompanyAlert, { label: string; hint: string }> = {
  ...ALERTS,
  shame: { label: "Hall of shame", hint: "Every Sunday: last week's latest arrival and the early bird." },
  cover: { label: "Missing time reminder", hint: "On the 17th and 20th: how much time each person still has to make up." },
  waiting: { label: "Waiting request reminders", hint: "A daily nudge to managers and the CEO about requests nobody has answered. New requests still notify." },
  hunt: { label: "Office hunt", hint: "When a new thing is hidden or a new round starts." },
  wishes: { label: "Birthday wishes", hint: "When a teammate leaves someone a wish on their birthday wall." },
};

export const DEFAULT_PREFS: Prefs = {
  theme: "light",
  accent: "gold",
  bg: "plain",
  text: "md",
  density: "comfy",
  motion: "calm",
  radius: "round",
  nickname: "",
  // On phones the two columns stack left then right: request, what you sent, then the rest.
  left: ["today", "request", "requests"],
  right: ["balance", "mood", "celebrate", "quote", "week", "inToday", "off", "breakroom", "holidays"],
  hidden: [],
  alerts: { prayer: false, punch: true, weather: true, team: true, weekly: true, news: true, quote: true },
  autoPunch: true,
  showPrayer: true,
  zone: true,
  look: LOOK,
};

const pick = <T extends Record<string, unknown>>(opts: T, v: unknown, d: keyof T): keyof T =>
  typeof v === "string" && v in opts ? (v as keyof T) : d;

/** Accepts anything (old saved data, a form) and returns a complete, valid Prefs. */
export function normalizePrefs(raw: unknown): Prefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is CardId => typeof x === "string" && (CARD_IDS as string[]).includes(x)) : null);
  const seen = new Set<CardId>();
  const uniq = (xs: CardId[]) => xs.filter((x) => (seen.has(x) ? false : (seen.add(x), true)));
  const left = uniq(ids(r.left) ?? DEFAULT_PREFS.left);
  const right = uniq(ids(r.right) ?? DEFAULT_PREFS.right);
  if (!seen.has("today")) { left.unshift("today"); seen.add("today"); } // the widgets card leads Home for everyone
  // New cards slot in where they sit by default (after the card before them), not at the very end.
  for (const id of CARD_IDS) {
    if (seen.has(id)) continue;
    const order = DEFAULT_PREFS.right;
    const before = order.slice(0, Math.max(0, order.indexOf(id))).reverse().find((x) => right.includes(x));
    right.splice(before ? right.indexOf(before) + 1 : right.length, 0, id);
    seen.add(id);
  }
  return {
    theme: r.look === LOOK ? pick(THEMES, r.theme, DEFAULT_PREFS.theme) : DEFAULT_PREFS.theme,
    accent: r.look === LOOK ? pick(ACCENTS, r.accent, DEFAULT_PREFS.accent) : DEFAULT_PREFS.accent,
    bg: pick(BACKGROUNDS, r.bg, DEFAULT_PREFS.bg),
    text: pick(TEXT_SIZES, r.text, DEFAULT_PREFS.text),
    density: pick(DENSITIES, r.density, DEFAULT_PREFS.density),
    motion: pick(MOTIONS, r.motion, DEFAULT_PREFS.motion),
    radius: pick(RADII, r.radius, DEFAULT_PREFS.radius),
    nickname: typeof r.nickname === "string" ? r.nickname.trim().slice(0, 30) : "",
    left,
    right,
    hidden: ids(r.hidden) ?? [],
    alerts: normAlerts(r.alerts),
    autoPunch: r.zone === true ? r.autoPunch === true : DEFAULT_PREFS.autoPunch,
    showPrayer: r.showPrayer !== false,
    zone: true,
    look: LOOK,
  };
}

function normAlerts(v: unknown): Alerts {
  const a = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const b = (k: keyof Alerts) => (typeof a[k] === "boolean" ? (a[k] as boolean) : DEFAULT_PREFS.alerts[k]);
  return { prayer: b("prayer"), punch: b("punch"), weather: b("weather"), team: b("team"), weekly: b("weekly"), news: b("news"), quote: b("quote") };
}
