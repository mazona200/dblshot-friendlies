// Shared by server and browser code: no database imports here.

export const MOODS = [
  { v: 1, emoji: "😴", label: "Tired" },
  { v: 2, emoji: "😐", label: "Meh" },
  { v: 3, emoji: "🙂", label: "Good" },
  { v: 4, emoji: "🔥", label: "On fire" },
] as const;
/** A message back for each mood, in Egyptian Arabic. Picked by person and day, so it stays the same all day. */
const MOOD_MESSAGES: Record<number, string[]> = {
  1: [
    "😴 قوم اعمل قهوة الأول، وبعدين نتكلم.",
    "😴 تعبان؟ خد بريك صغير واشرب مية. الشغل مش هيطير.",
    "😴 النهارده يوم هادي. اعمل الحاجات السهلة الأول.",
    "😴 النوم حلو برضه، بس استحمل للآخر النهارده وبكرة أحسن.",
    "😴 لو محتاج حاجة، قول لحد في الفريق. إحنا هنا.",
  ],
  2: [
    "😐 ماشي، يوم عادي. يمكن يتحسن بعد الغدا.",
    "😐 ميه بالمية هتتظبط. ابدأ بحاجة صغيرة وكمّل.",
    "😐 عادي، مش كل يوم لازم يبقى تحفة.",
    "😐 حط سماعاتك وشغّل حاجة بتحبها. هيفرق.",
    "😐 نص اليوم عدّى خلاص… أو قرب 😅",
  ],
  3: [
    "🙂 حلو! خلي اليوم ده يكمل كده.",
    "🙂 مزاج حلو؟ وزّع منه شوية على الفريق.",
    "🙂 جميل. يوم حلو عليك إن شاء الله.",
    "🙂 كده تمام. اشكر حد ساعدك قريب.",
    "🙂 الطاقة دي هي اللي محتاجينها.",
  ],
  4: [
    "🔥 يا عم الحماس! يلا نقفل كل التاسكات النهارده.",
    "🔥 ولّعتها! محدش يقف قدامك النهارده.",
    "🔥 على نار؟ استغل اليوم ده وخلّص الحاجة التقيلة.",
    "🔥 الطاقة دي توزّع على المكتب كله.",
    "🔥 أيوه بقى! ده يوم إنجازات.",
  ],
};
export function moodMessage(mood: number, userId: number, day: string): string {
  const list = MOOD_MESSAGES[mood];
  if (!list) return "";
  const seed = [...`${userId}:${day}`].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return list[seed % list.length];
}

export const moodEmoji = (v: number) => MOODS.find((m) => m.v === v)?.emoji ?? "🙂";

export const WISH_EMOJI = ["🎂", "🎉", "🥳", "🎈", "🎁", "❤️"];

export const AWARDS = {
  "early-bird": { emoji: "🐦", title: "Early Bird of the Month" },
  // No longer given out (kudos were removed); kept so past winners still show.
  kudos: { emoji: "👑", title: "Kudos Royalty" },
  improved: { emoji: "📈", title: "Most Improved" },
  "night-owl": { emoji: "🦉", title: "Night Owl" },
} as const;
export type AwardKind = keyof typeof AWARDS;

