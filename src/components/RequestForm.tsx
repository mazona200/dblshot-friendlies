"use client";

import { useToastAction } from "./toast";
import { useEffect, useMemo, useState } from "react";
import { submitRequest } from "@/app/actions";
import { CASUAL_IN_A_ROW, CASUAL_ROW_ERROR, casualRun, LEAVE_TYPES, MAX_PICKED, spansOf, type LeaveType } from "@/lib/leave";
import { addDays, countWorkingDays, fmtN, fmtDate, fmtRange, isISO, isWorkingDay, WEEKDAYS, type DayRules } from "@/lib/time";
import { Submit } from "./forms";
import { DocField } from "./DocUpload";
import { DayPicker } from "./DayPicker";

function localToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function nextWorkWeek(rules: DayRules, today: string): [string, string] {
  let d = addDays(today, 1);
  let n = 0;
  while (isWorkingDay(d, rules) && n++ < 14) d = addDays(d, 1); // to the weekend
  while (!isWorkingDay(d, rules) && n++ < 28) d = addDays(d, 1); // past the weekend
  const start = d;
  while (isWorkingDay(addDays(d, 1), rules) && n++ < 40) d = addDays(d, 1);
  return [start, d];
}

type Props = { rules: DayRules; typeSubs: Record<string, string>; route: string; annualLeft: number; casualLeft: number; initialType?: LeaveType; onSent?: () => void };

export function RequestForm(props: Props) {
  const [state, action] = useToastAction(submitRequest);
  // Remount the fields after a successful send so the form starts fresh.
  const resetKey = state?.ok ? state.at : 0;
  const { onSent } = props;
  useEffect(() => { if (state?.ok) onSent?.(); }, [state, onSent]);
  return (
    <form action={action} className="slip">
      <div className="slip-head">
        <span className="label">New request</span>
        <h2>Time off or work from home</h2>
        <p className="muted">{props.route}</p>
      </div>
      <Fields key={`${resetKey}-${props.initialType ?? "annual"}`} {...props} error={state?.error} />
    </form>
  );
}

function Fields({ rules, typeSubs, annualLeft, casualLeft, initialType, error }: Omit<Props, "route" | "onSent"> & { error?: string }) {
  const [today] = useState(localToday);
  const [type, setType] = useState<LeaveType>(initialType ?? "annual");
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [separate, setSeparate] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [half, setHalf] = useState(false);
  const [note, setNote] = useState("");

  const quick = useMemo(() => ({
    yesterday: [addDays(today, -1), addDays(today, -1)],
    today: [today, today],
    tomorrow: [addDays(today, 1), addDays(today, 1)],
    week: nextWorkWeek(rules, today),
  }) as Record<string, [string, string]>, [today, rules]);

  const single = separate || start === end;
  const valid = separate ? picked.length > 0 : isISO(start) && isISO(end) && end >= start;
  const spans = !valid ? [] : separate ? spansOf(picked, half) : [{ startDate: start, endDate: end, half: half && single }];
  const days = spans.reduce((n, x) => n + countWorkingDays(x.startDate, x.endDate, x.half, rules), 0);
  const tooLong = type === "casual" && spans.some((x) => casualRun(x, spans.filter((o) => o !== x), rules) > CASUAL_IN_A_ROW);
  const toggle = (d: string) => setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : p.length < MAX_PICKED ? [...p, d].sort() : p));
  const weekendNames = [...rules.weekend].sort().map((i) => WEEKDAYS[i]).join(" & ");

  return (
      <div className="slip-body">
        <fieldset className="types">
          <legend>What kind?</legend>
          {(Object.keys(LEAVE_TYPES) as LeaveType[]).map((k) => (
            <label key={k} className="tpick" data-t={k}>
              <input type="radio" name="type" value={k} checked={type === k} onChange={() => setType(k)} />
              <span className="tile"><b>{LEAVE_TYPES[k].label}</b><small>{typeSubs[k]}</small></span>
            </label>
          ))}
        </fieldset>
        <p className="hint" style={{ fontSize: ".88rem" }}>{LEAVE_TYPES[type].hint}</p>

        <div className="field">
          <span>When?</span>
          <div className="when-mode" role="group" aria-label="How to pick the days">
            <button type="button" className="chip" aria-pressed={!separate} onClick={() => setSeparate(false)}>Days in a row</button>
            <button type="button" className="chip" aria-pressed={separate} onClick={() => setSeparate(true)}>Separate days</button>
          </div>
        </div>
        {separate ? (
          <>
            <input type="hidden" name="dates" value={picked.join(",")} />
            <DayPicker picked={picked} onToggle={toggle} rules={rules} today={today} />
          </>
        ) : (
          <>
          <div className="quick" role="group" aria-label="Quick dates">
            {[["yesterday", "Yesterday"], ["today", "Today"], ["tomorrow", "Tomorrow"], ["week", "Next work week"]].map(([k, label]) => (
              <button key={k} type="button" className="chip" aria-pressed={start === quick[k][0] && end === quick[k][1]}
                onClick={() => { setStart(quick[k][0]); setEnd(quick[k][1]); }}>{label}</button>
            ))}
          </div>
        <div className="dates">
          <label className="field"><span>From</span>
            <input type="date" name="start" id="f-start" value={start} required
              onChange={(e) => { const v = e.target.value; setStart(v); if (!end || end < v) setEnd(v); }} /></label>
          <label className="field"><span>To</span>
            <input type="date" name="end" id="f-end" value={end} min={start} required onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
          </>
        )}
        <label className={"check" + (single ? "" : " off")}>
          <input type="checkbox" name="half" id="f-half" checked={half && single} disabled={!single} onChange={(e) => setHalf(e.target.checked)} /> {separate ? "Half day on each one" : "Half day only"}
        </label>
        <label className="field"><span>Note <span className="opt">{type === "other" ? "(required)" : "(optional)"}</span></span>
          <textarea name="note" id="f-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={type === "wfh" ? "e.g. Waiting for a delivery, working on the Q4 deck" : type === "exam" ? "e.g. Statistics final, 10 AM" : "e.g. Family trip to Dahab"} /></label>

        {type === "sick" ? <DocField /> : null}
        <div className="slip-foot">
        <div className={"tally" + (valid && days === 0 ? " zero" : "")} aria-live="polite">
          <strong>{!valid ? separate ? "Tap the days you want" : "Pick your dates" : days === 0 ? "No working days" : days === 0.5 ? "Half a working day" : `${fmtN(days)} working ${days === 1 ? "day" : "days"}`}</strong>
          {valid ? <span className="muted">{separate ? picked.map((d) => fmtDate(d)).join(", ") : fmtRange(start, end)}</span> : null}
          {valid && days > 0 && (type === "annual" || type === "casual") ? (
            <span className="sub" style={{ color: tooLong || annualLeft - days < 0 || (type === "casual" && days > casualLeft) ? "var(--bad)" : "var(--fg)", fontWeight: 600 }}>
              {tooLong
                ? CASUAL_ROW_ERROR
                : annualLeft - days < 0
                ? `That's ${fmtN(days - annualLeft)} more than you have left. HR will follow up on the extra.`
                : type === "casual" && days > casualLeft
                  ? `You have ${fmtN(casualLeft)} casual ${casualLeft === 1 ? "day" : "days"} left. Consider annual leave instead.`
                  : `Leaves you ${fmtN(annualLeft - days)} annual ${annualLeft - days === 1 ? "day" : "days"} once approved.`}
            </span>
          ) : null}
          <span className="sub">{weekendNames ? `${weekendNames} and public holidays` : "Public holidays"} are not counted.</span>
        </div>
        {error ? <p className="msg bad" role="alert">{error}</p> : null}
        <Submit pendingText="Sending…" disabled={!valid || days === 0 || tooLong}>Send request <span className="arr" aria-hidden="true">→</span></Submit>
        </div>
      </div>
  );
}
