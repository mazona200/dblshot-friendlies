"use client";

import { cairoHour, fmtDuration } from "@/lib/time";
import { isNativeApp } from "@/lib/native";
import { locate, warmLocation } from "@/lib/geo";
import { onHere, watchHere } from "@/lib/here";
import { inZone, type Office } from "@/lib/distance";
import { NativeScanButton } from "./NativeScan";

import { useToastAction } from "./toast";
import { useEffect, useRef, useState, useTransition } from "react";
import { autoPunchIn, punchFromHome, punchIn, punchOut } from "@/app/actions";
import { usePrefs } from "./Prefs";
import { emitToastAfterReload } from "./toast";
import { useFormStatus } from "react-dom";

const PLACE: Record<string, string> = { home: "from home", qr: "scanned the office QR", office: "at the office", remote: "away from the office", unknown: "no location shared", located: "location saved", wifi: "on the office Wi-Fi" };

/** Auto punch-in only runs between these hours (Cairo), so passing by at night doesn't count. */
const AUTO_FROM = 6, AUTO_TO = 18;

function fmt(mins: number) {
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}

/** Opened from the Home Screen (installed web app), not inside the browser. */
function isHomeScreenApp() {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

export function PunchCard({ current, sessions, workedMin, late, stale, todayNote, workStart, qrOnly = false, autoOk = false, office = null }: {
  current: { inAt: string; inTime: string; place: string } | null;
  sessions: string[];
  workedMin: number;
  late: number;
  stale: string | null;
  todayNote: string | null;
  workStart: string;
  /** Admin requires scanning the office QR (and today isn't an approved WFH day). */
  qrOnly?: boolean;
  /** When set, punching only works within this many metres of the office. */
  rangeM?: number | null;
  /** Today is an office working day with no leave, so auto punch-in may run. */
  autoOk?: boolean;
  /** The office and its punch-in zone, once an admin has set it. */
  office?: Office | null;
}) {
  const { prefs, update } = usePrefs();
  const [inState, inAction] = useToastAction(punchIn);
  const [outState, outAction] = useToastAction(punchOut);
  const [homeState, homeAction] = useToastAction(punchFromHome);
  const [locating, setLocating] = useState(false);
  const [pending, startTransition] = useTransition();
  const [now, setNow] = useState<number | null>(null);
  const [native, setNative] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => { setNative(isNativeApp()); void warmLocation(); }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 20000);
    return () => clearInterval(id);
  }, []);

  // Auto punch-in: while the app is open on an office day, punch in the moment they step into the zone.
  const tried = useRef(0);
  const fresh = !current && !sessions.length;
  const [blocked, setBlocked] = useState(false);
  const { lat, lng, radius } = office ?? {};
  useEffect(() => {
    if (!prefs.autoPunch || !autoOk || !fresh || qrOnly || lat === undefined || lng === undefined || radius === undefined) return;
    const zone = { lat, lng, radius };
    let sending = false;
    const off = onHere(async (here, error) => {
      setBlocked(error === "denied");
      const h = cairoHour();
      // At most one try a minute, so a refused one doesn't repeat on every GPS update.
      if (sending || !here || !inZone(here, zone) || h < AUTO_FROM || h >= AUTO_TO || Date.now() - tried.current < 60_000) return;
      sending = true;
      tried.current = Date.now();
      const fd = new FormData();
      fd.set("lat", String(here.lat)); fd.set("lng", String(here.lng)); fd.set("acc", String(here.acc));
      try {
        const res = await autoPunchIn(null, fd);
        if (res?.ok) { emitToastAfterReload(res); window.location.reload(); return; }
      } catch { /* offline: the next GPS update tries again */ }
      sending = false;
    });
    const stop = watchHere();
    return () => { off(); stop(); };
  }, [prefs.autoPunch, autoOk, fresh, qrOnly, lat, lng, radius]);

  // App icon shortcut "Punch in" opens /?do=punch.
  const shortcut = useRef(false);
  useEffect(() => {
    if (shortcut.current || new URLSearchParams(window.location.search).get("do") !== "punch") return;
    shortcut.current = true;
    setTimeout(() => {
      window.history.replaceState(null, "", "/");
      if (!qrOnly) document.querySelector<HTMLButtonElement>(".punch .btn.punch-in")?.click();
    }, 400);
  }, [qrOnly]);

  const running = current && now ? Math.max(0, (now - new Date(current.inAt).getTime()) / 60000) : 0;
  const total = workedMin + running;

  async function punch() {
    setLocating(true);
    const r = await locate();
    setLocating(false);
    const fd = new FormData();
    if ("here" in r) { fd.set("lat", String(r.here.lat)); fd.set("lng", String(r.here.lng)); fd.set("acc", String(r.here.acc)); }
    else {
      fd.set("locErr", r.error);
      if (native) fd.set("native", "1");
      else if (isHomeScreenApp()) fd.set("pwa", /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "ios" : "android");
    }
    startTransition(() => (current ? outAction(fd) : inAction(fd)));
  }
  const busy = locating || pending;
  // Punch out the same way you punched in: from home → only the home button; at the office → only the office ones.
  const inFromHome = current?.place === "home";
  const inAtOffice = !!current && !inFromHome;

  return (
    <div className="punch">
      <div className="block-head">
        <span className="label">Attendance · today</span>
        <span className="muted" style={{ fontSize: ".85rem" }}>Starts {workStart}</span>
      </div>
      <div className="punch-state">
        <div style={{ display: "grid", gap: 6 }}>
          <span className={"live" + (current ? "" : " off")}>{current ? `Punched in at ${current.inTime.replace(" ", "\u00a0")}` : sessions.length ? "Punched out" : "Not punched in yet"}</span>
          {current ? <span className="muted" style={{ fontSize: ".85rem" }}>{PLACE[current.place] ?? current.place}</span> : null}
        </div>
        <div className={"ring" + (current ? " running" : "")} role="img" aria-label={`${fmt(total)} worked today out of an 8 hour day`}>
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs>
              <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FFE08A" />
                <stop offset="100%" stopColor="#FCB912" />
              </linearGradient>
            </defs>
            <circle className="track" cx="60" cy="60" r="52" />
            <circle className="bar" cx="60" cy="60" r="52" style={{ strokeDashoffset: 326.7 * (1 - Math.min(1, total / 480)) }} />
          </svg>
          <div className="ring-in">
            <div className="clock" suppressHydrationWarning>{fmt(total)}</div>
            <span>of 8h</span>
          </div>
        </div>
      </div>
      {late > 0 ? <p className="msg bad">Late by {fmtDuration(late)} today.</p> : null}
      {todayNote ? <p className="muted">{todayNote}</p> : null}
      {stale ? <p className="warn-line" style={{ fontSize: ".88rem" }}>{stale}</p> : null}
      {inFromHome ? null : qrOnly && !(current && current.place !== "qr") ? (
        <div className="qr-hint">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2zM16 16h2v2h-2z" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
          <span><b>{current ? "Scan the office QR to punch out" : "Scan the office QR to punch in"}</b><small>{native ? "Tap the button and point your phone at the office QR code." : "Open your phone camera and point it at the code on the office screen."}</small></span>
          {native ? <NativeScanButton label={current ? "Scan to punch out" : "Scan to punch in"} className={"btn " + (current ? "punch-out" : "punch-in")} /> : null}
        </div>
      ) : (
            <button type="button" className={"btn " + (current ? "punch-out" : "punch-in") + (!current && !sessions.length && !busy ? " pulse" : "")} onClick={punch} disabled={busy}>
          {locating ? "Getting your location…" : pending ? "Saving…" : current ? "Punch out" : sessions.length ? "Punch in again" : "Punch in"}
          {!busy ? <span className="arr" aria-hidden="true">→</span> : null}
        </button>
      )}
      {native && !qrOnly && !inFromHome ? <NativeScanButton label={current ? "Or scan the office QR to punch out" : "Or scan the office QR"} className="btn" /> : null}
      {inAtOffice ? null : (
        <form action={homeAction} className={"home-punch" + (inFromHome ? " only" : "")}>
          <HomeSubmit label={current ? "Punch out from home" : sessions.length ? "Punch in again from home" : "Punch in from home"} />
        </form>
      )}
      {homeState?.error ? <p className="msg bad" role="alert">{homeState.error}</p> : null}
      {!qrOnly ? (
        <label className="wg-switch auto-punch">
          <input type="checkbox" checked={prefs.autoPunch} onChange={() => update({ autoPunch: !prefs.autoPunch })} />
          <span><b>Auto punch-in at the office</b><small className="muted">{prefs.autoPunch && blocked ? "Location is blocked for Friendlies, so this can't work yet. Allow it in your phone's settings." : "Open the app in the zone on the map and you're punched in. Punch out yourself."}</small></span>
        </label>
      ) : null}
      {sessions.length ? (
        <div className="sessions" aria-label="Today's sessions">
          {sessions.map((s, i) => <span key={i} className="sess">{s}</span>)}
        </div>
      ) : null}
      {inState?.error || outState?.error ? <p className="msg bad" role="alert">{inState?.error ?? outState?.error}</p> : null}
    </div>
  );
}

function HomeSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn home-btn" disabled={pending}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-8.5Z" fill="currentColor" /></svg>
      {pending ? "Saving…" : label}
    </button>
  );
}
