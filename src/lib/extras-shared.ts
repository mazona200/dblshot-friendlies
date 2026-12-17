// Shared by server and browser code: no database imports here.

export const MOODS = [
  { v: 1, emoji: "😴", label: "Tired" },
  { v: 2, emoji: "😐", label: "Meh" },
  { v: 3, emoji: "🙂", label: "Good" },
  { v: 4, emoji: "🔥", label: "On fire" },
] as const;
export const moodEmoji = (v: number) => MOODS.find((m) => m.v === v)?.emoji ?? "🙂";

export const WISH_EMOJI = ["🎂", "🎉", "🥳", "🎈", "🎁", "❤️"];

export const AWARDS = {
  "early-bird": { emoji: "🐦", title: "Early Bird of the Month" },
  kudos: { emoji: "👑", title: "Kudos Royalty" },
  improved: { emoji: "📈", title: "Most Improved" },
  "night-owl": { emoji: "🦉", title: "Night Owl" },
} as const;
export type AwardKind = keyof typeof AWARDS;

