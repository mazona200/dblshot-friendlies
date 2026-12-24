import Link from "next/link";

const ICONS = {
  in: <><circle cx="12" cy="12" r="11" opacity=".4" /><path d="M15.5 8.5l-7 7M8.5 10v5.5H14" className="ln" /></>,
  out: <><circle cx="12" cy="12" r="11" opacity=".4" /><path d="M8.5 15.5l7-7M10 8.5h5.5V14" className="ln" /></>,
  break: <><circle cx="12" cy="14" r="9" opacity=".4" /><path d="M9 2.5h6M12 9.5v5" className="ln" /></>,
  over: <><rect x="2" y="2" width="20" height="20" rx="6" opacity=".4" /><path d="M7 13h4M14 13h3M7 17h2M12 17h5" className="ln" /></>,
};
export type Pill = { text: string; tone: "good" | "bad" | "plain" | "none" };

/** One Overview card: icon, name, a big value with a status beside it, and a line below. */
export function Tile({ icon, title, value, pill, side, note, href }: { icon: keyof typeof ICONS; title: string; value: React.ReactNode; pill?: Pill; side?: React.ReactNode; note: React.ReactNode; href: string }) {
  return (
    <div className="ov">
      <div className="ov-top">
        <span className="ov-ico"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">{ICONS[icon]}</svg></span>
        <b>{title}</b>
        <Link prefetch={false} href={href} className="ov-more" aria-label={`${title} details`}><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="12" cy="19" r="1.6" /></svg></Link>
      </div>
      <div className="ov-val"><strong className="num">{value}</strong><i aria-hidden="true" />{pill ? <span className={"ov-pill " + pill.tone}>{pill.text}</span> : <strong className="num">{side}</strong>}</div>
      <p>{note}</p>
    </div>
  );
}
