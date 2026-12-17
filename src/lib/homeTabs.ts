import type { CardId } from "./prefs";

/** On phones, Home is split into three tabs under the punch card so it isn't one long scroll. */
export const HOME_TABS = [
  { id: "today", label: "Today", cards: ["today", "mood", "quote", "week", "holidays"] },
  { id: "requests", label: "Requests", cards: ["request", "requests", "balance"] },
  { id: "team", label: "Team", cards: ["celebrate", "inToday", "off", "awards", "kudos", "polls", "breakroom"] },
] as const satisfies readonly { id: string; label: string; cards: readonly CardId[] }[];
export type TabId = (typeof HOME_TABS)[number]["id"];
export const isTabId = (v: unknown): v is TabId => HOME_TABS.some((t) => t.id === v);
