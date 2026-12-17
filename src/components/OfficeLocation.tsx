"use client";

import { useRef, useState } from "react";

export function OfficeLocation({ lat, lng }: { lat: number | null; lng: number | null }) {
  const [la, setLa] = useState(lat == null ? "" : String(lat));
  const [ln, setLn] = useState(lng == null ? "" : String(lng));
  const [msg, setMsg] = useState("");
  const box = useRef<HTMLDivElement>(null);
  function useMine() {
    if (!("geolocation" in navigator)) { setMsg("This browser can't share its location."); return; }
    setMsg("Getting your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLa(p.coords.latitude.toFixed(6)); setLn(p.coords.longitude.toFixed(6)); queueMicrotask(() => box.current?.dispatchEvent(new Event("input", { bubbles: true }))); setMsg(`Got it (accurate to about ${Math.round(p.coords.accuracy)} m). Save settings to keep it.`); },
      () => setMsg("Location was blocked. Allow it in your browser, or paste the coordinates."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }
  return (
    <>
      <div className="grid2">
        <label className="field"><span>Latitude</span><input type="text" inputMode="decimal" name="officeLat" value={la} onChange={(e) => setLa(e.target.value)} placeholder="30.0444" /></label>
        <label className="field"><span>Longitude</span><input type="text" inputMode="decimal" name="officeLng" value={ln} onChange={(e) => setLn(e.target.value)} placeholder="31.2357" /></label>
      </div>
      <div className="row-wrap" ref={box}>
        <button type="button" className="btn sm" onClick={useMine}>Use my current location</button>
        {msg ? <span className="hint">{msg}</span> : null}
      </div>
    </>
  );
}
