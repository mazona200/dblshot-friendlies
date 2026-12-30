"use client";

import { useEffect, useState } from "react";
import { distanceM, fmtDistance, inZone, type Office } from "@/lib/distance";
import type { Here } from "@/lib/geo";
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
  useEffect(() => onHere((h) => setHere(h)), []);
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
  const r = office.radius / metresPerPx(office.lat, z);
  const c = toPx(office.lat, office.lng, z);
  const col = Math.floor(c.x / TILE), row = Math.floor(c.y / TILE);
  const tiles = [-2, -1, 0, 1, 2].flatMap((dx) => [-2, -1, 0, 1, 2].map((dy) => ({ x: col + dx, y: row + dy })));
  const me = here ? toPx(here.lat, here.lng, z) : null;
  const dot = me && Math.abs(me.x - c.x) < 600 && Math.abs(me.y - c.y) < 300 ? { x: me.x - c.x, y: me.y - c.y } : null;

  return (
    <div className={"pmap" + (inside ? " inside" : "")}>
      <div className="pmap-world" aria-hidden="true">
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element -- map tiles come straight from OpenStreetMap
          <img key={`${z}/${t.x}/${t.y}`} src={`https://tile.openstreetmap.org/${z}/${t.x}/${t.y}.png`} alt="" width={TILE} height={TILE} draggable={false} decoding="async"
            onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} style={{ left: t.x * TILE - c.x, top: t.y * TILE - c.y }} />
        ))}
        <span className="pmap-zone" style={{ width: r * 2, height: r * 2, margin: -r }} />
        <span className="pmap-office"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        {dot ? <span className="pmap-me" style={{ transform: `translate(${dot.x}px, ${dot.y}px)` }}><Person /></span> : null}
      </div>
      {chips}
      <a className="pmap-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
    </div>
  );
}
