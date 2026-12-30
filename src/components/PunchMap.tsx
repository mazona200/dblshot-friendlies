"use client";

import { useEffect, useRef, useState } from "react";
import { distanceM, fmtDistance, inZone, type Office } from "@/lib/distance";
import type { Here, LocError } from "@/lib/geo";
import { onHere, watchHere } from "@/lib/here";

const TILE = 256;
/** Position on the whole-world map, in pixels, at a zoom level. */
function toPx(lat: number, lng: number, z: number) {
  const size = TILE * 2 ** z, s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}
const metresPerPx = (lat: number, z: number) => (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;

const Person = () => (
  <svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="8" r="4.5" fill="currentColor" opacity=".45" /><ellipse cx="12" cy="17.5" rx="7" ry="4.5" fill="currentColor" /></svg>
);

/** The streets around the office with the punch-in zone drawn to scale, and where you are when location is allowed. */
export function PunchMap({ office, place, label, time }: { office: Office | null; place: string | null; label: string; time: string }) {
  const [here, setHere] = useState<Here | null>(null);
  const [error, setError] = useState<LocError | null>(null);
  const [asking, setAsking] = useState(false);
  const [box, setBox] = useState({ w: 340, h: 220 });
  const ref = useRef<HTMLDivElement>(null);
  const stopAsked = useRef<(() => void) | null>(null);
  useEffect(() => onHere((h, e) => { setHere(h); setError(e); if (h || e) setAsking(false); }), []);
  useEffect(() => () => { stopAsked.current?.(); stopAsked.current = null; }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  /** Safari and some phones don't say whether location is allowed, so the person can ask for it here. */
  function showMe() {
    setError(null);
    setAsking(true);
    stopAsked.current?.();
    stopAsked.current = watchHere();
  }
  // Follow along only if location is already allowed: opening Home should never ask just for the map.
  useEffect(() => {
    if (!office || !navigator.permissions) return;
    let off: (() => void) | null = null, gone = false;
    navigator.permissions.query({ name: "geolocation" as PermissionName })
      .then((p) => { if (!gone && p.state === "granted") off = watchHere(); })
      .catch(() => {});
    return () => { gone = true; off?.(); };
  }, [office]);

  const inside = !!office && !!here && inZone(here, office);
  const away = office && here ? distanceM(here.lat, here.lng, office.lat, office.lng) : null;
  const where = place ?? (inside ? "In the office zone" : away !== null ? `${fmtDistance(away)} from office` : "Checked at punch-in");
  const chips = (
    <>
      <span className="pmap-chip"><small>Location</small><b>{where}</b></span>
      <span className="pmap-chip"><small>{label}</small><b>{time}</b></span>
    </>
  );
  if (!office) return <div className="pmap drawn">{chips}</div>;

  // The closest zoom where the whole zone still fits.
  let z = 18;
  while (z > 10 && office.radius / metresPerPx(office.lat, z) > 96) z--;
  // Room around the office (it sits at 58% of the height), leaving space for the chips and the credit.
  const room = { x: box.w / 2 - 34, up: box.h * 0.58 - 84, down: box.h * 0.42 - 50 };
  const offset = (zoom: number) => {
    if (!here) return null;
    const a = toPx(here.lat, here.lng, zoom), b = toPx(office.lat, office.lng, zoom);
    return { x: a.x - b.x, y: a.y - b.y };
  };
  const fits = (o: { x: number; y: number } | null) => !o || (Math.abs(o.x) <= room.x && -o.y <= room.up && o.y <= room.down);
  // Zoom out a little when that brings the person onto the map; further away they get an arrow at the edge
  // (a bit further in, so the distance label fits).
  for (let zoom = z; zoom >= 14; zoom--) if (fits(offset(zoom))) { z = zoom; break; }
  const me = offset(z);
  const far = !fits(me);
  const edge = me && far ? Math.min((room.x - 28) / Math.abs(me.x || 1), (me.y < 0 ? room.up : room.down) / Math.abs(me.y || 1)) : 1;
  const dot = me ? { x: me.x * edge, y: me.y * edge, turn: (Math.atan2(me.y, me.x) * 180) / Math.PI } : null;
  const blur = here && !far ? here.acc / metresPerPx(office.lat, z) : 0;

  const r = office.radius / metresPerPx(office.lat, z);
  const c = toPx(office.lat, office.lng, z);
  const col = Math.floor(c.x / TILE), row = Math.floor(c.y / TILE);
  const tiles = [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1, 2].map((dy) => ({ x: col + dx, y: row + dy })));

  return (
    <div ref={ref} className={"pmap" + (inside ? " inside" : "")}>
      <div className="pmap-world" aria-hidden="true">
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element -- map tiles come straight from OpenStreetMap
          <img key={`${z}/${t.x}/${t.y}`} src={`https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png`} alt="" width={TILE} height={TILE} draggable={false} decoding="async"
            onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ left: t.x * TILE - c.x, top: t.y * TILE - c.y }} />
        ))}
        <span className="pmap-zone" style={{ width: r * 2, height: r * 2, margin: -r }} />
        <span className="pmap-office"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        {dot && blur > 24 ? <span className="pmap-blur" style={{ width: blur * 2, height: blur * 2, margin: -blur, transform: `translate(${dot.x}px, ${dot.y}px)` }} /> : null}
        {dot ? (
          <span className={"pmap-me" + (far ? " far" : "")} style={{ transform: `translate(${dot.x}px, ${dot.y}px)` }}>
            {far ? <i className="pmap-way" style={{ transform: `rotate(${dot.turn}deg)` }} /> : null}
            <Person /><b>{far && away !== null ? `You · ${fmtDistance(away)}` : "You"}</b>
          </span>
        ) : null}
      </div>
      {chips}
      {here ? null : (
        <button type="button" className="pmap-find" onClick={showMe} disabled={asking}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="2" fill="currentColor" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          <span role="status">{asking ? "Finding you…" : error === "denied" ? "Location is blocked. Allow it in settings, then tap here" : error ? "Couldn't find you. Try again" : "Show where I am"}</span>
        </button>
      )}
      <a className="pmap-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
}
