import Link from "next/link";
import { Fragment } from "react";
import { LoginClock } from "./LoginClock";

const HEADLINE = ["Clock", "in.", "Take", "time", "off.", "Feel", "at", "home."];

/**
 * The login / sign-up screen: a navy-and-gold stage with a live Cairo clock and
 * floating glass widgets, next to (desktop) or under (phone) the form card.
 * Everything on the stage is decoration, hidden from screen readers.
 */
export function AuthShell({ label, title, children, foot }: { label?: string; title?: string; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="auth2">
      <section className="auth2-stage">
        <div className="auth2-glow g1" aria-hidden="true" />
        <div className="auth2-glow g2" aria-hidden="true" />
        <div className="auth2-ring" aria-hidden="true" />
        <Link prefetch={false} href="/" className="auth2-brand" aria-label="Dblshot Friendlies home">
          <img src="/brand/mark.png" alt="" width={34} height={34} />
          <img src="/brand/word-white.png" alt="Dblshot" height={20} />
          <span>Friendlies</span>
        </Link>

        <h1 className="auth2-head" aria-label="Clock in. Take time off. Feel at home.">
          {HEADLINE.map((w, i) => (
            <Fragment key={i}>
              <span className="aw" aria-hidden="true"><span className={i === HEADLINE.length - 1 ? "ai gold" : "ai"} style={{ "--i": i } as React.CSSProperties}>{w}</span></span>
              {i === 1 || i === 4 ? <br /> : " "}
            </Fragment>
          ))}
        </h1>
        <p className="auth2-sub">Attendance, leave and the good stuff in between, for the Dblshot team.</p>

        <div className="auth2-widgets" aria-hidden="true">
          <div className="auth2-glass w-clock"><LoginClock /></div>
          <div className="auth2-glass w-punch"><i className="dot" /> <span><b>Punched in</b><small>9:58 AM · Office</small></span></div>
          <div className="auth2-glass w-leave">
            <small>Annual leave</small>
            <b>21 <span>days left</span></b>
            <div className="pips">{Array.from({ length: 12 }, (_, i) => <i key={i} className={i < 4 ? "on" : ""} style={{ "--i": i } as React.CSSProperties} />)}</div>
          </div>
          <div className="auth2-glass w-week">
            <small>This week</small>
            <div className="bars">{[62, 88, 74, 96, 40].map((h, i) => <span key={i} style={{ "--h": `${h}%`, "--i": i } as React.CSSProperties}><i /><em>{"SMTWT"[i]}</em></span>)}</div>
          </div>
        </div>
      </section>

      <section className="auth2-panel">
        {title ? (
          <div className="auth2-card">
            <div className="auth2-card-head">
              {label ? <span className="label">{label}</span> : null}
              <h2>{title}</h2>
            </div>
            {children}
          </div>
        ) : children}
        {foot ? <div className="auth2-foot">{foot}</div> : null}
      </section>
    </div>
  );
}
