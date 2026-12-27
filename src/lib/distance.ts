/** Metres between two points on the map. */
export function distanceM(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const fmtDistance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

export type Office = { lat: number; lng: number; radius: number };
/** A location vaguer than this can't tell whether someone is inside the zone. */
export const CLEAR_FIX_M = 100;
export const inZone = (h: { lat: number; lng: number; acc: number }, o: Office) =>
  h.acc <= CLEAR_FIX_M && distanceM(h.lat, h.lng, o.lat, o.lng) <= o.radius;
