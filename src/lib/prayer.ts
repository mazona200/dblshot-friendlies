import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";

export const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;
export type PrayerName = (typeof PRAYERS)[number];
export type Prayer = { name: PrayerName; at: Date };

/** Cairo, used until an admin sets the office location. */
export const CAIRO = { lat: 30.0444, lng: 31.2357 };

/** Prayer times for a Cairo calendar day (YYYY-MM-DD), Egyptian General Authority of Survey method. */
export function prayerTimes(day: string, lat: number, lng: number): Prayer[] {
  const [y, m, d] = day.split("-").map(Number);
  const params = CalculationMethod.Egyptian();
  params.madhab = Madhab.Shafi;
  const t = new PrayerTimes(new Coordinates(lat, lng), new Date(y, m - 1, d, 12), params);
  return [
    { name: "Fajr", at: t.fajr },
    { name: "Dhuhr", at: t.dhuhr },
    { name: "Asr", at: t.asr },
    { name: "Maghrib", at: t.maghrib },
    { name: "Isha", at: t.isha },
  ];
}
