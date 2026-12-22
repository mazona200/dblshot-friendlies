"use client";
import { useState } from "react";
import type { Read, Topic } from "@/lib/reads";

const COVER: Record<Topic, string> = { marketing: "📈", software: "💻", design: "🎨" };

type Story = Omit<Read, "at"> & { date: string };
const TABS: { id: "latest" | Topic; label: string }[] = [
  { id: "latest", label: "Latest" },
  { id: "marketing", label: "Marketing" },
  { id: "software", label: "Software" },
  { id: "design", label: "Design" },
];

/** The article's own photo, or a plain branded cover when it has none or it fails to load. */
function Photo({ story }: { story: Story }) {
  const [bad, setBad] = useState(false);
  if (!story.image || bad) return <span className="read-cover" aria-hidden="true">{COVER[story.topic]}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={story.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad(true)} />;
}

const initials = (s: string) => s.split(" ").map((w) => w[0]).join("").slice(0, 2);
const Source = ({ story }: { story: Story }) => (
  <span className="read-source"><i aria-hidden="true">{initials(story.source)}</i><span>{story.source}</span></span>
);

/** The newest of each topic first, then one per source, so no topic or busy source fills the Latest tab. */
const mixed = (items: Story[]) => {
  const topics = items.filter((r, i) => items.findIndex((x) => x.topic === r.topic) === i);
  const sources = items.filter((r, i) => !topics.some((t) => t.source === r.source) && items.findIndex((x) => x.source === r.source) === i);
  return [...new Set([...topics, ...sources, ...items])];
};

export function ReadsView({ items }: { items: Story[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("latest");
  const tabs = TABS.filter((t) => t.id === "latest" || items.some((r) => r.topic === t.id));
  const [top, ...more] = (tab === "latest" ? mixed(items) : items.filter((r) => r.topic === tab)).slice(0, 5);
  return (
    <section id="reads" className="card block reads">
      <div className="block-head"><h2>Daily reads</h2><span className="muted">Updated through the day</span></div>
      <div className="reads-tabs" role="group" aria-label="Topic">
        {tabs.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
            {t.id === "latest" ? <span aria-hidden="true">✦ </span> : null}{t.label}
          </button>
        ))}
      </div>
      <div className="reads-body">
        <a key={top.link} className="read-top" href={top.link} target="_blank" rel="noopener noreferrer">
          <Photo story={top} />
          <span className="read-top-text">
            <span className="read-title"><span>{top.title}</span></span>
            <span className="read-foot"><Source story={top} /><span className="read-pill">{top.minutes ? `✦ ${top.minutes} min` : top.date}</span></span>
          </span>
        </a>
        <ul className="reads-list">
          {more.map((r) => (
            <li key={r.link}>
              <a href={r.link} target="_blank" rel="noopener noreferrer">
                <span className="read-thumb"><Photo story={r} /></span>
                <span className="read-main"><Source story={r} /><b>{r.title}</b></span>
                <span className="read-pills">{r.minutes ? <span className="read-pill">✦ {r.minutes} min</span> : null}<span className="read-pill">{r.date}</span></span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
