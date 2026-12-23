import { unstable_cache } from "next/cache";

/**
 * Daily reads on the News page: the newest marketing, software and design headlines from public RSS feeds.
 * Only the headline, the article's own preview photo and a link to the original are shown.
 * Feeds are cached for 3 hours, article details for a day.
 */
export type Topic = "marketing" | "software" | "design";
export const TOPIC_EMOJI: Record<Topic, string> = { marketing: "📈", software: "💻", design: "🎨" };
type Item = { title: string; link: string; source: string; at: number; words: number };
export type Read = { title: string; link: string; source: string; at: number; topic: Topic; image: string | null; minutes: number | null };

const FEEDS = {
  marketing: [
    { source: "Search Engine Journal", site: "searchenginejournal.com", url: "https://www.searchenginejournal.com/feed/" },
    { source: "Social Media Examiner", site: "socialmediaexaminer.com", url: "https://www.socialmediaexaminer.com/feed/" },
    { source: "Practical Ecommerce", site: "practicalecommerce.com", url: "https://www.practicalecommerce.com/feed" },
    { source: "MarTech", site: "martech.org", url: "https://martech.org/feed/" },
  ],
  software: [
    { source: "InfoQ", site: "infoq.com", url: "https://feed.infoq.com/" },
    { source: "GitHub Blog", site: "github.com", url: "https://github.blog/feed/" },
    { source: "Smashing Magazine", site: "smashingmagazine.com", url: "https://www.smashingmagazine.com/feed/" },
  ],
  design: [
    { source: "Creative Bloq", site: "creativebloq.com", url: "https://www.creativebloq.com/feeds.xml" },
    { source: "Abduzeedo", site: "abduzeedo.com", url: "https://abduzeedo.com/rss.xml" },
    { source: "BP&O", site: "bpando.org", url: "https://bpando.org/feed/" },
    { source: "The Dieline", site: "thedieline.com", url: "https://www.thedieline.com/feed" },
  ],
} as const;

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? all;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
const tag = (item: string, name: string) => {
  const raw = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "";
  return decode(raw.replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")).trim();
};

const wordsIn = (html: string) => decode(html.replace(/<(script|style|pre)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).split(/\s+/).filter(Boolean).length;
/** Only https links on the source's own site: we fetch these pages, so a feed can't point us elsewhere. */
const onSite = (link: string, site: string) => {
  try {
    const u = new URL(link);
    return u.protocol === "https:" && (u.hostname === site || u.hostname.endsWith(`.${site}`));
  } catch {
    return false;
  }
};

export function parseFeed(xml: string, source: string, site: string): Item[] {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).flatMap((item) => {
    const title = tag(item, "title").replace(/\s+via @.*$/, "").replace(/^(Article|Podcast|Presentation|Mini book): /i, "").replace(/\s+/g, " ").slice(0, 180);
    const link = tag(item, "link");
    const at = Date.parse(tag(item, "pubDate"));
    return title && onSite(link, site) && Number.isFinite(at) ? [{ title, link, source, at, words: wordsIn(tag(item, "content:encoded")) }] : [];
  });
}

const UA = { "User-Agent": "Mozilla/5.0 (compatible; FeedReader/1.0)" };

async function feed({ source, site, url }: { source: string; site: string; url: string }): Promise<Item[]> {
  try {
    const res = await fetch(url, { headers: UA, next: { revalidate: 3 * 3600 }, signal: AbortSignal.timeout(5000) });
    return res.ok ? parseFeed(await res.text(), source, site) : [];
  } catch {
    return [];
  }
}

/** The newest headline of each source first, then the next newest from any, up to `count`. Nothing older than 10 days. */
export function pickReads(lists: Item[][], now: number, count = 5): Item[] {
  const newest = (a: Item, b: Item) => b.at - a.at;
  const fresh = lists.map((l) => l.filter((r) => now - r.at < 10 * 86_400_000).sort(newest));
  const firsts = fresh.flatMap((l) => l.slice(0, 1));
  const rest = fresh.flatMap((l) => l.slice(1)).sort(newest);
  return [...firsts, ...rest].slice(0, count).sort(newest);
}

/** An article's preview photo and word count. Only this small answer is cached: some pages are over the 2 MB cache limit. */
const peek = unstable_cache(async (link: string): Promise<{ image: string | null; words: number }> => {
  const res = await fetch(link, { headers: UA, cache: "no-store", signal: AbortSignal.timeout(5000) });
  if (res.status >= 500) throw new Error(`${res.status} from ${link}`); // not cached, so it's tried again
  if (!res.ok) return { image: null, words: 0 };
  const html = await res.text();
  const meta = html.match(/<meta\b[^>]*>/gi)?.find((m) => /["']og:image["']/i.test(m))?.match(/content=(["'])(.*?)\1/i)?.[2];
  const src = meta ? decode(meta) : "";
  return { image: /^https:\/\//.test(src) ? src : null, words: wordsIn((html.match(/<p[\s>][\s\S]*?<\/p>/gi) ?? []).join(" ")) };
}, ["read-details"], { revalidate: 86_400 });

/** The photo the article shares with link previews, and how long it takes to read (about 220 words a minute). */
async function details(item: Item, topic: Topic): Promise<Read> {
  const { words, ...rest } = item;
  const page = await peek(item.link).catch(() => ({ image: null, words: 0 })); // no photo: the card shows a plain cover
  const count = words || page.words;
  return { ...rest, topic, image: page.image, minutes: count >= 80 ? Math.max(1, Math.round(count / 220)) : null };
}

export async function dailyReads(): Promise<Read[]> {
  const now = Date.now();
  const topics = await Promise.all((Object.keys(FEEDS) as Topic[]).map(async (topic) => {
    const picked = pickReads(await Promise.all(FEEDS[topic].map(feed)), now);
    return Promise.all(picked.map((r) => details(r, topic)));
  }));
  return topics.flat().sort((a, b) => b.at - a.at);
}

/** The newest story of each topic from the last 2 days that isn't in `seen`, for the daily notification. */
export function newsToSend(reads: Read[], seen: Set<string>, now: number): Read[] {
  return (Object.keys(FEEDS) as Topic[]).flatMap((topic) =>
    reads.filter((r) => r.topic === topic && now - r.at < 2 * 86_400_000 && !seen.has(r.link)).sort((a, b) => b.at - a.at).slice(0, 1));
}
