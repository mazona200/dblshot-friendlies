import { redirect } from "next/navigation";
import { SplitText } from "@/components/motion";
import { requireUser } from "@/lib/auth";
import { activeUsers, getSettings } from "@/lib/data";
import { getDb, schema } from "@/db";
import { HoursField, SettingsForm } from "@/components/SettingsForm";
import { HolidayEditor } from "@/components/HolidayEditor";
import { OfficeLocation } from "@/components/OfficeLocation";
import { KioskCard } from "@/components/KioskCard";
import { FixedQrCard } from "@/components/FixedQrCard";
import { OfficeNetworkCard } from "@/components/OfficeNetworkCard";
import { SettingsJump } from "@/components/SettingsJump";
import { CompanyAlerts } from "@/components/CompanyAlerts";
import { AlertPrefs } from "@/components/AlertPrefs";
import { clientIp } from "@/lib/ip";
import { WEEKDAYS } from "@/lib/time";

export default async function SettingsPage() {
  const me = await requireUser();
  if (!me.isAdmin) redirect("/");
  const s = await getSettings();
  const [team, subs] = await Promise.all([activeUsers(), getDb().then((db) => db.select({ userId: schema.pushSubscriptions.userId }).from(schema.pushSubscriptions))]);
  const withPush = new Set(subs.map((x) => x.userId));
  const noPush = team.filter((p) => !withPush.has(p.id));
  return (
    <div className="stack-lg">
      <div className="view-head"><div className="titles"><span className="label">Admin</span><SplitText text="Settings" /></div></div>
      <SettingsJump />
      <SettingsForm>
        <section className="card block" id="set-leave">
          <h2>Leave policy</h2>
          <div className="grid2">
            <label className="field"><span>First-year annual days</span><input type="number" name="firstYearDays" min={0} max={60} step={0.5} defaultValue={s.firstYearDays} required /></label>
            <label className="field"><span>Annual days after one year</span><input type="number" name="annualDays" min={0} max={60} step={0.5} defaultValue={s.annualDays} required /></label>
          </div>
          <label className="field"><span>Casual days cap</span><input type="number" name="casualCap" min={0} max={30} step={0.5} defaultValue={s.casualCap} required /></label>
          <details className="how"><summary>How annual days are counted</summary><p className="hint">Annual days are counted month by month from each start date (set it on the People page): the first-year days for the first 12 months, then the full days, and 30 a year after 10 years. Example with 15 and 21: someone who starts on 1 July gets 7.5 days for July–December, 7.5 for January–June, then 10.5 for July–December. Unused days carry into the next year and never expire. By law (14/2025, art. 125) the company must settle or pay them at least every 3 years. Casual days come out of the annual balance, up to the cap.</p></details>
        </section>
        <section className="card block" id="set-hours">
          <h2>Working hours</h2>
          <div className="grid2">
            <label className="field"><span>Work starts</span><input type="time" name="workStart" defaultValue={s.workStart} required /></label>
            <label className="field"><span>Grace (minutes)</span><input type="number" name="graceMinutes" min={0} max={120} defaultValue={s.graceMinutes} /></label>
            <label className="field"><span>Hours in a normal day</span><input type="number" name="dayHours" min={1} max={16} step={0.5} defaultValue={s.dayHours} /></label>
            <HoursField name="earlyLeaveMinutes" label="Early leave per month (hours)" minutes={s.earlyLeaveMinutes} max={16} />
          </div>
          <p className="hint">A first punch-in after start time plus grace counts as late. In Leek wa el 3aleek, time beyond a normal day is extra and time under it is missing; extra covers missing. Early leave is each person&apos;s monthly allowance; time they book doesn&apos;t count as missing. Set 0 to turn it off.</p>
        </section>
        <section className="card block" id="set-daysoff">
          <h2>Days off</h2>
          <fieldset>
            <legend>Weekend (never counted)</legend>
            <div className="wd">
              {WEEKDAYS.map((d, i) => (
                <label key={d}><input type="checkbox" name="weekend" value={i} defaultChecked={s.weekend.includes(i)} /><span>{d}</span></label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Public holidays (never counted)</legend>
            <HolidayEditor initial={s.holidays} />
          </fieldset>
        </section>
        <section className="card block" id="set-office">
          <h2>Office location</h2>
          <p className="hint">Used to mark punches as &ldquo;At office&rdquo; or &ldquo;Away from office&rdquo;. Stand in the office and tap the button, or paste coordinates from Google Maps.</p>
          <OfficeLocation lat={s.officeLat} lng={s.officeLng} />
          <label className="field"><span>Radius (metres)</span><input type="number" name="officeRadiusM" min={50} max={5000} defaultValue={s.officeRadiusM} /></label>
        </section>
        <section className="card block span-2" id="set-punching">
          <h2>Punching rules</h2>
          <label className="switch-row">
            <span className="switch-text"><strong>Require the office QR to punch in</strong><span className="hint">When on, the app&apos;s punch button only works on approved work-from-home days. Everyone else scans the QR on the office screen.</span></span>
            <input type="checkbox" role="switch" className="switch" name="requireQr" defaultChecked={s.requireQr} />
          </label>
          <label className="switch-row">
            <span className="switch-text"><strong>Only allow punching inside the office range</strong><span className="hint">When on, people can punch in or out only when their phone shows they are within the radius above (about {s.officeRadiusM} m). It applies to the punch button and to scanning the QR. Approved work-from-home days are exempt. Set the office location above first.</span></span>
            <input type="checkbox" role="switch" className="switch" name="enforceLocation" defaultChecked={s.enforceLocation} />
          </label>
        </section>
      </SettingsForm>
      <div id="set-alerts"><CompanyAlerts off={s.alertsOff} /></div>
      <AlertPrefs off={s.alertsOff} title="Notifications just for me" />
      <OfficeNetworkCard ips={s.officeIps} current={await clientIp()} />
      <div className="card block">
        <div className="block-head"><h2>Phone notifications</h2><span className="muted">{team.length - noPush.length} of {team.length} people have them on</span></div>
        {noPush.length ? (
          <>
            <p className="muted">These people get no notifications at all, so they miss approvals, reminders and punch alerts:</p>
            <p><strong>{noPush.map((p) => p.name).join(", ")}</strong></p>
            <p className="hint">Ask them to open Friendlies and tap “Turn on” on Home. On iPhone they first need to add it to the Home Screen (Share → Add to Home Screen) and open it from there.</p>
          </>
        ) : <p className="muted">Everyone has notifications on at least one device.</p>}
      </div>
      <div id="set-qr"><FixedQrCard hasCode={!!s.fixedQrCode} /></div>
      <KioskCard kioskKey={s.kioskKey} />
    </div>
  );
}
