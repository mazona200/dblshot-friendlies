"use client";

import type { Here, LocError } from "./geo";

/** One live location watch shared by the map and auto punch-in. It pauses while the app is in the background. */
type Listener = (h: Here | null, error: LocError | null) => void;
const listeners = new Set<Listener>();
let last: Here | null = null;
/** When `last` was read. An old position must never count as being here now. */
let at = 0;
let error: LocError | null = null;
let users = 0;
let id: number | null = null;

const tell = () => listeners.forEach((l) => l(last, error));

function start() {
  if (id !== null || !users || document.visibilityState !== "visible") return;
  if (!("geolocation" in navigator)) { error = "unsupported"; tell(); return; }
  id = navigator.geolocation.watchPosition(
    (p) => { last = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; at = Date.now(); error = null; tell(); },
    (e) => { error = e.code === e.PERMISSION_DENIED ? "denied" : "timeout"; if (error === "denied") { last = null; stop(); } tell(); },
    { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
  );
}
function stop() {
  if (id !== null) navigator.geolocation.clearWatch(id);
  id = null;
}
const onVisible = () => (document.visibilityState === "visible" ? start() : stop());

/** Hear about the position whenever something is watching it. Never asks for permission by itself. */
export function onHere(l: Listener) {
  listeners.add(l);
  const now = Date.now() - at < 30_000 ? last : null;
  if (now || error) l(now, error);
  return () => { listeners.delete(l); };
}

/** Keep following the position until the returned function is called. Asks for permission if it wasn't given yet. */
export function watchHere() {
  if (users++ === 0) document.addEventListener("visibilitychange", onVisible);
  start();
  return () => {
    if (--users > 0) return;
    document.removeEventListener("visibilitychange", onVisible);
    stop();
  };
}
