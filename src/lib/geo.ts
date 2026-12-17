"use client";

export type Here = { lat: number; lng: number; acc: number };
/** Why we couldn't read a location: the phone/browser blocked it, or it couldn't get a fix in time. */
export type LocError = "denied" | "timeout" | "unsupported";

function once(highAccuracy: boolean, timeout: number, maximumAge: number): Promise<Here | GeolocationPositionError> {
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      (e) => resolve(e),
      { enableHighAccuracy: highAccuracy, timeout, maximumAge },
    );
  });
}

/** Good enough to check the office range without waiting for a better GPS fix. */
const GOOD_M = 80;
/** After this long, take the best fix we have instead of waiting for a better one. */
const SETTLE_MS = 3500;
/** Hard stop: give up after this long. */
const MAX_MS = 15000;

/** "granted", "denied" or "prompt" (also "prompt" when the browser can't tell us). */
async function permission(): Promise<PermissionState> {
  try {
    if (!navigator.permissions) return "prompt";
    return (await navigator.permissions.query({ name: "geolocation" as PermissionName })).state;
  } catch {
    return "prompt";
  }
}

/**
 * The phone's current position, fast.
 * - Already allowed: asks for precise GPS and the quicker Wi-Fi/cell location at the same time;
 *   a good fix wins at once, otherwise the best one after a few seconds.
 * - Not allowed yet: asks ONCE and waits for the person to answer the "Allow location?" popup.
 *   (iPhone Home Screen apps show that popup often; a second request made while it's open is
 *   refused straight away, which used to look like "location blocked" even after tapping Allow.)
 */
export async function locate(): Promise<{ here: Here } | { error: LocError }> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) return { error: "unsupported" };
  if ((await permission()) !== "granted") {
    const r = await once(true, MAX_MS, 30000);
    if (!("code" in r)) return { here: r };
    if (r.code === r.PERMISSION_DENIED) return { error: "denied" };
    // Allowed, but no GPS fix in time (indoors): Wi-Fi/cell location is usually enough.
    const r2 = await once(false, 8000, 120000);
    return "code" in r2 ? { error: r2.code === r2.PERMISSION_DENIED ? "denied" : "timeout" } : { here: r2 };
  }
  return new Promise((resolve) => {
    let best: Here | null = null;
    let pending = 2;
    let denials = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(settle);
      clearTimeout(stop);
      // "Blocked" only when every request was refused; one refusal alone can be a timing hiccup.
      resolve(best ? { here: best } : { error: denials === 2 ? "denied" : "timeout" });
    };
    const take = (r: Here | GeolocationPositionError) => {
      pending--;
      if ("code" in r) { if (r.code === r.PERMISSION_DENIED) denials++; }
      else if (!best || r.acc < best.acc) best = r;
      if ((best && best.acc <= GOOD_M) || pending === 0) finish();
    };
    const settle = setTimeout(() => { if (best) finish(); }, SETTLE_MS);
    const stop = setTimeout(finish, MAX_MS);
    once(true, MAX_MS, 30000).then(take);
    once(false, MAX_MS, 120000).then(take);
  });
}

/** If location is already allowed, fetch a rough fix in the background so the punch is instant. */
export async function warmLocation() {
  try {
    if (typeof navigator === "undefined" || !("geolocation" in navigator) || !navigator.permissions) return;
    const st = await navigator.permissions.query({ name: "geolocation" as PermissionName });
    if (st.state === "granted") void once(false, 15000, 120000);
  } catch { /* not supported: punch will ask normally */ }
}

/** The phone's current position, or null if it can't be read. */
export async function getLocation(): Promise<Here | null> {
  const r = await locate();
  return "here" in r ? r.here : null;
}
