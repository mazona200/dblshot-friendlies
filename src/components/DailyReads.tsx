import { dailyReads } from "@/lib/reads";
import { cairoDate, fmtDate } from "@/lib/time";

/** Today's marketing and software headlines. Shows nothing if no source answers. */
export async function DailyReads() {
  const reads = await dailyReads();
  const groups = [
    { key: "marketing", title: "📈 Marketing", items: reads.marketing },
    { key: "software", title: "💻 Software", items: reads.software },
  ].filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <section id="reads" className="stack">
      <div className="block-head"><h2>Daily reads</h2><span className="muted">Updated through the day</span></div>
      <div className="reads">
        {groups.map((g) => (
          <div key={g.key} className="card block">
            <h3>{g.title}</h3>
            <ul className="reads-list">
              {g.items.map((r) => (
                <li key={r.link}>
                  <a href={r.link} target="_blank" rel="noopener noreferrer">{r.title}</a>
                  <small>{r.source} · {fmtDate(cairoDate(new Date(r.at)), { year: undefined })}</small>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
