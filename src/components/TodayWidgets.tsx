import { getSettings } from "@/lib/data";
import { getWeather, weatherHeadsUp } from "@/lib/weather";
import { CAIRO, prayerTimes } from "@/lib/prayer";
import { addDays, cairoDate, cairoTime } from "@/lib/time";
import { PrayerTile } from "./TodayClient";

/** Home's widget card: today's weather at the office and prayer times. */
export async function TodayWidgets() {
  const s = await getSettings();
  const lat = s.officeLat ?? CAIRO.lat;
  const lng = s.officeLng ?? CAIRO.lng;
  const today = cairoDate();
  const weather = await getWeather(lat, lng);
  const prayers = [...prayerTimes(today, lat, lng), { ...prayerTimes(addDays(today, 1), lat, lng)[0], tomorrow: true }]
    .map((p) => ({ name: p.name, at: p.at.toISOString(), label: cairoTime(p.at), tomorrow: "tomorrow" in p }));
  const heads = weather ? weatherHeadsUp(weather) : null;


  return (
    <div className="card block a-today">
      <div className="widgets">
        <section className="wg wg-weather" aria-label="Weather today">
          <span className="wg-label">Weather · Office</span>
          {weather ? (
            <>
              <div className="wg-temp"><span className="wg-ico" aria-hidden="true">{weather.icon}</span><b className="num">{weather.now}°</b></div>
              <span className="wg-main">{weather.text}</span>
              <span className="muted num">H {weather.hi}° · L {weather.lo}°{weather.windMax >= 8 ? ` · Wind ${Math.round(weather.windMax * 3.6)} km/h` : ""}</span>
              {heads ? <span className="wg-alert">{heads.title}</span> : null}
              <a className="wg-credit" href="https://www.met.no/en" target="_blank" rel="noopener noreferrer">Forecast: MET Norway</a>
            </>
          ) : (
            <span className="muted">Weather isn&apos;t available right now.</span>
          )}
        </section>

        <PrayerTile prayers={prayers} off={s.alertsOff.includes("prayer")} />

      </div>
    </div>
  );
}

