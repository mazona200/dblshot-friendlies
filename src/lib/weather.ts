import { cairoDate } from "./time";

/**
 * Today's weather at the office, from the Norwegian Meteorological Institute (api.met.no):
 * free, no key, commercial use allowed with credit (shown on the card). Cached 30 min.
 */
export type Weather = {
  now: number;           // °C
  hi: number;
  lo: number;
  text: string;          // "Sunny", "Light rain"…
  icon: string;          // emoji
  rainMm: number;        // today's total
  windMax: number;       // m/s
  thunder: boolean;
};

type Step = { time: string; data: { instant: { details: { air_temperature: number; wind_speed: number } }; next_1_hours?: { summary: { symbol_code: string }; details: { precipitation_amount: number } }; next_6_hours?: { summary: { symbol_code: string } } } };

const LOOK: [RegExp, string, string][] = [
  [/thunder/, "Thunderstorms", "⛈️"],
  [/heavyrain/, "Heavy rain", "🌧️"],
  [/lightrain|lightrainshowers/, "Light rain", "🌦️"],
  [/rain|sleet|snow/, "Rain", "🌧️"],
  [/fog/, "Foggy", "🌫️"],
  [/partlycloudy/, "Partly cloudy", "⛅"],
  [/cloudy/, "Cloudy", "☁️"],
  [/fair_night|clearsky_night/, "Clear night", "🌙"],
  [/fair/, "Mostly sunny", "🌤️"],
  [/clearsky/, "Sunny", "☀️"],
];
const describe = (code: string) => {
  const hit = LOOK.find(([re]) => re.test(code));
  return hit ? { text: hit[1], icon: hit[2] } : { text: "Fair", icon: "🌤️" };
};

/** Round to ~1 km: enough for a forecast, and we don't send the exact office spot anywhere. */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Last good forecast per spot, kept for 3 hours so a dropped connection doesn't blank the card. */
const lastGood = new Map<string, { at: number; w: Weather }>();

export async function getWeather(lat: number, lng: number): Promise<Weather | null> {
  const key = `${r2(lat)},${r2(lng)}`;
  // MET Norway sometimes drops the connection: try twice, then fall back to the last good answer.
  for (let attempt = 0; attempt < 2; attempt++) {
    const w = await fetchWeather(lat, lng);
    if (w) { lastGood.set(key, { at: Date.now(), w }); return w; }
  }
  const old = lastGood.get(key);
  return old && Date.now() - old.at < 3 * 3600_000 ? old.w : null;
}

async function fetchWeather(lat: number, lng: number): Promise<Weather | null> {
  try {
    const res = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${r2(lat)}&lon=${r2(lng)}`, {
      headers: { "User-Agent": "dblshot-friendlies/1.0 https://dblshot-friendlies.vercel.app" },
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { properties: { timeseries: Step[] } };
    const steps = json.properties.timeseries;
    const today = cairoDate();
    const todays = steps.filter((s) => cairoDate(new Date(s.time)) === today);
    const nowStep = steps.find((s) => new Date(s.time).getTime() >= Date.now() - 3600_000) ?? steps[0];
    if (!nowStep) return null;
    const temps = (todays.length ? todays : [nowStep]).map((s) => s.data.instant.details.air_temperature);
    const code = nowStep.data.next_1_hours?.summary.symbol_code ?? nowStep.data.next_6_hours?.summary.symbol_code ?? "fair_day";
    const rest = todays.filter((s) => new Date(s.time).getTime() >= Date.now() - 3600_000);
    return {
      now: Math.round(nowStep.data.instant.details.air_temperature),
      hi: Math.round(Math.max(...temps)),
      lo: Math.round(Math.min(...temps)),
      ...describe(code),
      rainMm: Math.round(rest.reduce((a, s) => a + (s.data.next_1_hours?.details.precipitation_amount ?? 0), 0) * 10) / 10,
      windMax: Math.round(Math.max(...(rest.length ? rest : [nowStep]).map((s) => s.data.instant.details.wind_speed))),
      thunder: rest.some((s) => /thunder/.test(s.data.next_1_hours?.summary.symbol_code ?? "")),
    };
  } catch {
    return null;
  }
}

/** A friendly one-liner for the card and the morning alert, or null on an ordinary day. */
export function weatherHeadsUp(w: Weather): { title: string; body: string } | null {
  if (w.thunder) return { title: "⛈️ Thunderstorms expected today", body: `Stay safe on the way, and leave a little early if you can. High of ${w.hi}°.` };
  if (w.rainMm >= 1) return { title: "🌧️ Rain expected today", body: `About ${w.rainMm} mm. Take an umbrella and drive carefully. High of ${w.hi}°.` };
  if (w.windMax >= 11) return { title: "🌬️ Very windy today", body: `Winds up to ${Math.round(w.windMax * 3.6)} km/h, so dust is likely. Keep a mask handy and drive carefully.` };
  if (w.hi >= 38) return { title: "🔥 A very hot day", body: `Up to ${w.hi}°. Drink plenty of water and stay out of the midday sun.` };
  return null;
}
