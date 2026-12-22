/**
 * Daily reads on the News page: the newest marketing and software headlines from public RSS feeds.
 * Only the headline and a link to the original article are shown. Feeds are cached for 3 hours.
 */
export type Read = { title: string; link: string; source: string; at: number };

const FEEDS = {
  marketing: [
    { source: "Search Engine Journal", url: "https://www.searchenginejournal.com/feed/" },
    { source: "Social Media Today", url: "https://www.socialmediatoday.com/feeds/news/" },
    { source: "MarTech", url: "https://martech.org/feed/" },
  ],
  software: [
    { source: "InfoQ", url: "https://feed.infoq.com/" },
    { source: "GitHub Blog", url: "https://github.blog/feed/" },
    { source: "Smashing Magazine", url: "https://www.smashingmagazine.com/feed/" },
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

export function parseFeed(xml: string, source: string): Read[] {
  return (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? []).flatMap((item) => {
    const title = tag(item, "title").replace(/\s+via @.*$/, "").replace(/\s+/g, " ").slice(0, 180);
    const link = tag(item, "link");
    const at = Date.parse(tag(item, "pubDate"));
    return title && /^https:\/\//.test(link) && Number.isFinite(at) ? [{ title, link, source, at }] : [];
  });
}

async function feed({ source, url }: { source: string; url: string }): Promise<Read[]> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; FeedReader/1.0)" }, next: { revalidate: 3 * 3600 }, signal: AbortSignal.timeout(5000) });
    return res.ok ? parseFeed(await res.text(), source) : [];
  } catch {
    return [];
  }
}

/** The newest headline of each source first, then the next newest from any, up to `count`. Nothing older than 10 days. */
export function pickReads(lists: Read[][], now: number, count = 4): Read[] {
  const newest = (a: Read, b: Read) => b.at - a.at;
  const fresh = lists.map((l) => l.filter((r) => now - r.at < 10 * 86_400_000).sort(newest));
  const firsts = fresh.flatMap((l) => l.slice(0, 1));
  const rest = fresh.flatMap((l) => l.slice(1)).sort(newest);
  return [...firsts, ...rest].slice(0, count).sort(newest);
}

export async function dailyReads() {
  const [marketing, software] = await Promise.all([FEEDS.marketing, FEEDS.software].map((fs) => Promise.all(fs.map(feed))));
  const now = Date.now();
  return { marketing: pickReads(marketing, now), software: pickReads(software, now) };
}
