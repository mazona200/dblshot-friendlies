import type { DocumentDate, Equipment, Settings, User } from "@/db/schema";
import { SplitText } from "@/components/motion";
import { Person } from "@/components/Brand";
import { ConfirmButton, DeskTabs } from "@/components/Desk";
import { ActionForm, Submit } from "@/components/forms";
import { requireUser, seesEveryone } from "@/lib/auth";
import { activeUsers, getCeo, getSettings, SENIOR_DAYS, usersById } from "@/lib/data";
import { documentDates, equipmentList, handbookTopics, lettersIssued, lettersOf, lettersWaiting, runsDesk } from "@/lib/desk";
import { DESK_TABS, DOCUMENT_WARN_DAYS, DOCUMENTS, documentKind, EQUIPMENT, equipmentKind, letterRef, type DeskTab } from "@/lib/desk-shared";
import { avatarUrl } from "@/lib/files";
import { CASUAL_IN_A_ROW } from "@/lib/leave";
import { addDays, cairoDate, clock12, DAY, fmtDate, fmtDays, fmtDuration, fmtN, fmtStamp, PERIOD_END_DAY, toT, WEEKDAYS } from "@/lib/time";
import { askLetter, cancelLetter, decideLetter, deleteDocumentDate, deleteEquipment, deleteTopic, returnEquipment, saveCompany, saveDocumentDate, saveEquipment, saveTopic } from "@/app/desk-actions";

const LETTER_STATUS: Record<string, [string, string]> = {
  pending: ["With HR", "s-pending"],
  approved: ["Ready", "s-approved"],
  rejected: ["Declined", "s-rejected"],
  cancelled: ["Cancelled", "s-withdrawn"],
};
const day = (d: string) => fmtDate(d, { weekday: undefined, year: "numeric" });

const PdfLinks = ({ id }: { id: number }) => (
  <span className="row-wrap">
    <a className="btn sm" href={`/api/letter/${id}`} target="_blank" rel="noreferrer">Open PDF</a>
    <a className="btn sm" href={`/api/letter/${id}?download`}>Download</a>
  </span>
);

/** HR desk: employment letters, the handbook, company equipment and (for HR) document end dates, in one place. */
export default async function DeskPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const u = await requireUser();
  const { tab } = await searchParams;
  const manage = runsDesk(u), seesAll = manage || seesEveryone(u);
  const initial: DeskTab = DESK_TABS.find((t) => t === tab && (t !== "dates" || manage)) ?? "letters";
  const [s, people, team, ceo, mine, waiting, issued, topics, items, dates] = await Promise.all([
    getSettings(), usersById(), activeUsers(), getCeo(), lettersOf(u.id), lettersWaiting(u),
    manage ? lettersIssued() : Promise.resolve([]), handbookTopics(), equipmentList(seesAll ? undefined : u.id),
    manage ? documentDates() : Promise.resolve([]),
  ]);
  const today = cairoDate();
  const soon = dates.filter((d) => d.doc.endsOn <= addDays(today, DOCUMENT_WARN_DAYS)).length;

  const letters = (
    <>
      {waiting.length ? (
        <section className="stack">
          <div className="block-head"><h2>Waiting for you</h2><span className="muted">{waiting.length}</span></div>
          {waiting.map((l) => {
            const p = people.get(l.userId);
            return (
              <ActionForm key={l.id} action={decideLetter} className="card block">
                <input type="hidden" name="id" value={l.id} />
                <div className="block-head">
                  <Person name={p?.name ?? "Unknown"} sub={p?.title ?? undefined} photo={p ? avatarUrl(p) : null} />
                  <span className="sent">Sent {fmtStamp(l.createdAt)}</span>
                </div>
                <p>For: <b>{l.addressedTo ?? "To whom it may concern"}</b></p>
                {l.note ? <p className="req-note">{l.note}</p> : null}
                <div className="desk-fields">
                  <label className="field"><span>Name as on their ID, in English</span><input type="text" name="name" defaultValue={p?.name ?? ""} maxLength={100} required /></label>
                  <label className="field"><span>Job title</span><input type="text" name="title" defaultValue={p?.title ?? ""} maxLength={100} required /></label>
                  <label className="field"><span>Started on</span><input type="date" name="startDate" defaultValue={p?.startDate ?? ""} max={today} required /></label>
                </div>
                <label className="field"><span>Message to them <span className="opt">(optional, not printed)</span></span><input type="text" name="comment" maxLength={300} /></label>
                <div className="row-wrap">
                  <Submit className="btn ok" name="action" value="approved" pendingText="Saving…">Approve and make the PDF</Submit>
                  <Submit className="btn bad" name="action" value="rejected" pendingText="Saving…" formNoValidate>Decline</Submit>
                </div>
              </ActionForm>
            );
          })}
        </section>
      ) : null}
      <div className="desk-two">
        <ActionForm action={askLetter} className="card block" resetOnOk>
          <h2>Ask for an employment letter</h2>
          <p className="muted">It confirms your name, job title and start date. HR approves it, then you download the PDF here.</p>
          <label className="field"><span>Who is it for? <span className="opt">(optional, in English)</span></span><input type="text" name="addressedTo" maxLength={120} placeholder="e.g. a bank or an embassy" /></label>
          <label className="field"><span>Note to HR <span className="opt">(optional, not printed)</span></span><input type="text" name="note" maxLength={300} placeholder="e.g. I need it by Sunday" /></label>
          <div><Submit pendingText="Sending…">Send to HR</Submit></div>
        </ActionForm>
        <section className="card block">
          <h2>Your letters</h2>
          {mine.length ? (
            <ul className="desk-list">
              {mine.map((l) => (
                <li key={l.id}>
                  <div className="block-head"><b>{l.addressedTo ?? "To whom it may concern"}</b><span className={"pill " + LETTER_STATUS[l.status][1]}>{LETTER_STATUS[l.status][0]}</span></div>
                  <small>{l.status === "approved" ? `${letterRef(l)} · approved ${fmtStamp(l.decidedAt)}` : `Sent ${fmtStamp(l.createdAt)}`}</small>
                  {l.comment ? <p className="req-note">{l.comment}</p> : null}
                  {l.status === "approved" ? <PdfLinks id={l.id} /> : null}
                  {l.status === "pending" ? <ActionForm action={cancelLetter}><input type="hidden" name="id" value={l.id} /><Submit className="btn sm">Cancel</Submit></ActionForm> : null}
                </li>
              ))}
            </ul>
          ) : <div className="empty"><strong>No letters yet</strong>The ones you ask for show up here.</div>}
        </section>
      </div>
      {manage ? (
        <div className="desk-two">
          <ActionForm action={saveCompany} className="card block">
            <h2>Company details on letters</h2>
            {!s.companyName ? <p className="msg" style={{ color: "var(--warn)" }}>Letters say “Dblshot” until you add the registered company name.</p> : null}
            <label className="field"><span>Registered company name</span><input type="text" name="companyName" defaultValue={s.companyName ?? ""} maxLength={120} placeholder="Dblshot" /></label>
            <label className="field"><span>Address</span><input type="text" name="companyAddress" defaultValue={s.companyAddress ?? ""} maxLength={200} /></label>
            <label className="field"><span>Phone, email or registration number</span><input type="text" name="companyContact" defaultValue={s.companyContact ?? ""} maxLength={160} /></label>
            <div><Submit className="btn" pendingText="Saving…">Save details</Submit></div>
          </ActionForm>
          <section className="card block">
            <h2>Letters issued</h2>
            {issued.length ? (
              <ul className="desk-list">
                {issued.map((l) => (
                  <li key={l.id}>
                    <b>{l.content?.name ?? people.get(l.userId)?.name}</b>
                    <small>{letterRef(l)} · {l.addressedTo ?? "To whom it may concern"} · {l.content ? day(l.content.issuedOn) : ""}</small>
                    <PdfLinks id={l.id} />
                  </li>
                ))}
              </ul>
            ) : <p className="muted">None yet.</p>}
          </section>
        </div>
      ) : null}
    </>
  );

  return (
    <div className="stack-lg">
      <div className="view-head"><div className="titles"><span className="label">Letters, rules and equipment</span><SplitText text="HR desk" /></div></div>
      <DeskTabs key={initial} initial={initial} counts={{ letters: waiting.length, dates: soon }} panels={{
        letters,
        handbook: <Handbook u={u} s={s} team={team} ceo={ceo} topics={topics} manage={manage} today={today} />,
        equipment: <EquipmentTab items={items} people={people} team={team} manage={manage} seesAll={seesAll} />,
        ...(manage ? { dates: <DatesTab rows={dates} team={team} today={today} /> } : {}),
      }} />
    </div>
  );
}

function Contact({ p, what }: { p: User; what: string }) {
  return (
    <li>
      <div className="block-head">
        <Person name={p.name} sub={what} photo={avatarUrl(p)} />
        <span className="row-wrap">
          {p.phone ? <a className="btn sm" href={`tel:${p.phone}`}>Call</a> : null}
          {p.email ? <a className="btn sm" href={`mailto:${p.email}`}>Email</a> : null}
        </span>
      </div>
    </li>
  );
}

/** The rules come from the settings and leave rules the app really uses, so they can't go out of date. */
function Handbook({ u, s, team, ceo, topics, manage, today }: { u: User; s: Settings; team: User[]; ceo: User | null; topics: Awaited<ReturnType<typeof handbookTopics>>; manage: boolean; today: string }) {
  const [h, m] = s.workStart.split(":").map(Number);
  const start = h * 60 + m;
  const workDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !s.weekend.includes(d)).map((d) => WEEKDAYS[d]).join(", ");
  const holidays = s.holidays.filter((x) => x.date >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  const manager = team.find((p) => p.id === u.managerId);
  const hr = team.filter((p) => p.isHr && p.id !== u.id);
  return (
    <>
      <div className="desk-two">
        <section className="card block">
          <h2>🕙 Working hours</h2>
          <ul className="desk-rules">
            <li><b>{workDays}</b>, {clock12(start)} to {clock12((start + s.dayHours * 60) % 1440)}. If your own week is different, your calendar shows it.</li>
            <li>You count as late after <b>{clock12(start + s.graceMinutes)}</b>.</li>
            <li>Staying longer makes up late time, until the <b>{PERIOD_END_DAY}th</b> of the month. A new period starts on the {PERIOD_END_DAY + 1}st.</li>
            <li>You have <b>{fmtDuration(s.earlyLeaveMinutes)}</b> each period to arrive late or leave early. Ask for it from Home first.</li>
            <li>Forgot to punch? Open Attendance and press “Ask HR to fix” on that day.</li>
          </ul>
        </section>
        <section className="card block">
          <h2>🌴 Leave</h2>
          <ul className="desk-rules">
            <li><b>Annual:</b> {fmtDays(s.firstYearDays)} for your first 12 months, then {fmtN(s.annualDays)} a year, and {SENIOR_DAYS} after 10 years. Days you don&apos;t use move to next year.</li>
            <li><b>Casual:</b> short-notice days, up to {fmtN(s.casualCap)} a year and {CASUAL_IN_A_ROW} in a row. They come out of your annual days.</li>
            <li><b>Sick:</b> you can log it afterwards. Attach the doctor&apos;s note if you have one.</li>
            <li><b>Work from home:</b> uses no leave days. Still punch in and out.</li>
            <li><b>Unpaid:</b> doesn&apos;t come out of your annual days.</li>
            <li><b>Interns:</b> annual leave starts after 6 months.</li>
            <li><b>Who approves:</b> your manager, then the CEO.</li>
          </ul>
        </section>
        <section className="card block">
          <h2>🙋 Who to ask</h2>
          <ul className="desk-list">
            {manager ? <Contact p={manager} what="Your manager: leave and your work" /> : null}
            {hr.map((p) => <Contact key={p.id} p={p} what="HR: letters, punches, leave balance" />)}
            {ceo && ceo.id !== manager?.id && ceo.id !== u.id ? <Contact p={ceo} what="CEO: final leave approval" /> : null}
          </ul>
        </section>
        <section className="card block">
          <h2>🎉 Next public holidays</h2>
          {holidays.length ? <ul className="desk-rules">{holidays.map((x) => <li key={x.date + x.name}><b>{fmtDate(x.date, { year: "numeric" })}:</b> {x.name}</li>)}</ul> : <p className="muted">None added yet.</p>}
        </section>
        {topics.map((t) => (
          <section key={t.id} className="card block">
            <h2 dir="auto">{t.title}</h2>
            <p className="desk-text" dir="auto">{t.body}</p>
            {manage ? (
              <details className="desk-edit">
                <summary>Edit</summary>
                <TopicForm topic={t} />
                <ActionForm action={deleteTopic}><input type="hidden" name="id" value={t.id} /><ConfirmButton ask={`Remove “${t.title}” from the handbook?`}>Remove topic</ConfirmButton></ActionForm>
              </details>
            ) : null}
          </section>
        ))}
      </div>
      {manage ? (
        <section className="card block">
          <h2>Add a topic</h2>
          <p className="muted">For anything people keep asking, like dress code or how to get a new laptop. The hours, leave and holidays above come from Settings.</p>
          <TopicForm />
        </section>
      ) : null}
    </>
  );
}

function TopicForm({ topic }: { topic?: { id: number; title: string; body: string } }) {
  return (
    <ActionForm action={saveTopic} className="stack" resetOnOk>
      {topic ? <input type="hidden" name="id" value={topic.id} /> : null}
      <label className="field"><span>Title</span><input type="text" name="title" dir="auto" defaultValue={topic?.title} maxLength={80} required /></label>
      <label className="field"><span>Text</span><textarea name="body" dir="auto" rows={4} defaultValue={topic?.body} maxLength={4000} required /></label>
      <div><Submit className="btn" pendingText="Saving…">{topic ? "Save topic" : "Add topic"}</Submit></div>
    </ActionForm>
  );
}

function EquipmentTab({ items, people, team, manage, seesAll }: { items: Equipment[]; people: Map<number, User>; team: User[]; manage: boolean; seesAll: boolean }) {
  // Left = deactivated, or the account is gone and only the name is left.
  const left = (e: Equipment) => !!e.holderName && !(e.holderId && people.get(e.holderId)?.active);
  const back = items.filter((e) => left(e) && e.mustReturn);
  const storage = items.filter((e) => !e.holderName);
  const held = items.filter((e) => e.holderName && !back.includes(e));
  const groups = new Map<string, Equipment[]>();
  for (const e of held) {
    const key = e.holderId ? String(e.holderId) : `gone:${e.holderName}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const Item = ({ e, who }: { e: Equipment; who?: boolean }) => (
    <li>
      <div className="desk-item">
        <span className="desk-emoji" aria-hidden="true">{EQUIPMENT[equipmentKind(e.kind)].emoji}</span>
        <div>
          <b>{e.name}</b>
          <small>{[who ? `With ${e.holderName}` : "", EQUIPMENT[equipmentKind(e.kind)].label, e.serial ? `Serial ${e.serial}` : "", e.givenOn ? `since ${day(e.givenOn)}` : ""].filter(Boolean).join(" · ")}</small>
          {e.note ? <small dir="auto">{e.note}</small> : null}
          {e.holderName && !e.mustReturn ? <small>Theirs to keep</small> : null}
        </div>
        {manage && e.holderName ? <ActionForm action={returnEquipment} inlineError={false}><input type="hidden" name="id" value={e.id} /><Submit className="btn sm" pendingText="Saving…">Returned</Submit></ActionForm> : null}
      </div>
      {manage ? (
        <details className="desk-edit">
          <summary>Edit</summary>
          <EquipmentForm key={`${e.holderId}-${e.holderName}`} item={e} gone={left(e)} team={team} />
          <ActionForm action={deleteEquipment}><input type="hidden" name="id" value={e.id} /><ConfirmButton ask={`Remove ${e.name} from the list for good?`}>Remove from the list</ConfirmButton></ActionForm>
        </details>
      ) : null}
    </li>
  );
  if (!seesAll) {
    return (
      <section className="card block">
        <h2>Equipment under your name</h2>
        {items.length
          ? <><ul className="desk-list">{items.map((e) => <Item key={e.id} e={e} />)}</ul><p className="hint">If you leave Dblshot, everything here comes back unless it says “Theirs to keep”. Something wrong or broken? Tell HR.</p></>
          : <div className="empty"><strong>Nothing listed</strong>If you have a company laptop, screen or camera, tell HR so they can add it.</div>}
      </section>
    );
  }
  return (
    <>
      {back.length ? (
        <section className="card block desk-back">
          <div className="block-head"><h2>⚠️ Must come back</h2><span className="muted">{back.length} with people who left</span></div>
          <ul className="desk-list">{back.map((e) => <Item key={e.id} e={e} who />)}</ul>
        </section>
      ) : null}
      {!items.length ? <div className="empty"><strong>No equipment yet</strong>{manage ? "Add the first laptop, screen or camera below." : "HR hasn't added any yet."}</div> : null}
      {items.length ? (
        <div className="desk-two">
          {[...groups.values()].map((g) => {
            const p = g[0].holderId ? people.get(g[0].holderId) : undefined;
            return (
              <section key={g[0].id} className="card block">
                <div className="block-head"><Person name={p?.name ?? g[0].holderName ?? ""} sub={p?.active ? p.title ?? undefined : "Left Dblshot"} photo={p ? avatarUrl(p) : null} /><span className="muted">{g.length} {g.length === 1 ? "item" : "items"}</span></div>
                <ul className="desk-list">{g.map((e) => <Item key={e.id} e={e} />)}</ul>
              </section>
            );
          })}
          {storage.length ? (
            <section className="card block">
              <div className="block-head"><h2>In storage</h2><span className="muted">{storage.length} free</span></div>
              <ul className="desk-list">{storage.map((e) => <Item key={e.id} e={e} />)}</ul>
            </section>
          ) : null}
        </div>
      ) : null}
      {manage ? <section className="card block"><h2>Add equipment</h2><EquipmentForm team={team} /></section> : null}
    </>
  );
}

function EquipmentForm({ item, gone, team }: { item?: Equipment; gone?: boolean; team: User[] }) {
  return (
    <ActionForm action={saveEquipment} className="stack" resetOnOk>
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      <div className="desk-fields">
        <label className="field"><span>Type</span>
          <select name="kind" defaultValue={item ? equipmentKind(item.kind) : "laptop"}>{Object.entries(EQUIPMENT).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}</select>
        </label>
        <label className="field"><span>What is it?</span><input type="text" name="name" defaultValue={item?.name} maxLength={80} placeholder="e.g. MacBook Pro 14" required /></label>
        <label className="field"><span>Who has it?</span>
          <select name="holder" defaultValue={gone ? "keep" : item?.holderId ?? ""}>
            <option value="">Nobody, in storage</option>
            {gone ? <option value="keep">{item?.holderName} (left)</option> : null}
            {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Serial number <span className="opt">(optional)</span></span><input type="text" name="serial" defaultValue={item?.serial ?? ""} maxLength={80} autoCapitalize="characters" spellCheck={false} /></label>
      </div>
      <label className="field"><span>Note <span className="opt">(optional, they can see it)</span></span><input type="text" name="note" dir="auto" defaultValue={item?.note ?? ""} maxLength={200} placeholder="e.g. with charger, scratch on the lid" /></label>
      <label className="toggle"><input type="checkbox" name="mustReturn" defaultChecked={item?.mustReturn ?? true} /><span><b>Must come back</b><small>When the person leaves Dblshot</small></span></label>
      <div><Submit className="btn" pendingText="Saving…">{item ? "Save" : "Add equipment"}</Submit></div>
    </ActionForm>
  );
}

/** Contract, probation and ID end dates. HR and admins only. */
function DatesTab({ rows, team, today }: { rows: { doc: DocumentDate; user: User }[]; team: User[]; today: string }) {
  const left = (d: string) => Math.round((toT(d) - toT(today)) / DAY);
  const when = (n: number) => (n === 0 ? "Ends today" : n > 0 ? `${n} ${n === 1 ? "day" : "days"} left` : `Ended ${-n} ${n === -1 ? "day" : "days"} ago`);
  const list = (items: typeof rows) => (
    <ul className="desk-list">
      {items.map(({ doc, user }) => {
        const n = left(doc.endsOn), k = DOCUMENTS[documentKind(doc.kind)];
        return (
          <li key={doc.id}>
            <div className="desk-item">
              <span className="desk-emoji" aria-hidden="true">{k.emoji}</span>
              <div><b>{user.name}</b><small>{k.label} · {day(doc.endsOn)}</small>{doc.note ? <small dir="auto">{doc.note}</small> : null}</div>
              <span className={"pill " + (n < 0 ? "s-rejected" : n <= DOCUMENT_WARN_DAYS ? "s-pending" : "s-info")}>{when(n)}</span>
            </div>
            <details className="desk-edit">
              <summary>Edit or renew</summary>
              <DateForm key={`${doc.endsOn}-${doc.kind}`} doc={doc} team={team} />
              <ActionForm action={deleteDocumentDate}><input type="hidden" name="id" value={doc.id} /><ConfirmButton ask={`Remove ${user.name}'s ${k.what} date?`}>Remove</ConfirmButton></ActionForm>
            </details>
          </li>
        );
      })}
    </ul>
  );
  const near = rows.filter((r) => left(r.doc.endsOn) <= DOCUMENT_WARN_DAYS), later = rows.filter((r) => !near.includes(r));
  return (
    <>
      <p className="muted">Only HR and admins see this. HR gets one alert a month before each date. Only the date is kept, never a copy of the document.</p>
      {near.length ? <section className="card block desk-back"><div className="block-head"><h2>Needs your attention</h2><span className="muted">{near.length}</span></div>{list(near)}</section> : null}
      <div className="desk-two">
        <section className="card block"><h2>Add a date</h2><DateForm team={team} /></section>
        <section className="card block">
          <h2>Later</h2>
          {later.length ? list(later) : <div className="empty"><strong>{rows.length ? "Nothing else coming up" : "No dates yet"}</strong>{rows.length ? "Dates more than a month away show up here." : "Add the first contract, probation period or ID."}</div>}
        </section>
      </div>
    </>
  );
}

function DateForm({ doc, team }: { doc?: DocumentDate; team: User[] }) {
  return (
    <ActionForm action={saveDocumentDate} className="stack" resetOnOk>
      {doc ? <input type="hidden" name="id" value={doc.id} /> : null}
      <div className="desk-fields">
        <label className="field"><span>Who</span>
          <select name="userId" defaultValue={doc?.userId ?? ""} required><option value="" disabled>Pick a person</option>{team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
        <label className="field"><span>What</span>
          <select name="kind" defaultValue={doc ? documentKind(doc.kind) : "contract"}>{Object.entries(DOCUMENTS).map(([k, v]) => <option key={k} value={k}>{v.emoji} {v.label}</option>)}</select>
        </label>
        <label className="field"><span>Ends on</span><input type="date" name="endsOn" defaultValue={doc?.endsOn} required /></label>
      </div>
      <label className="field"><span>Note <span className="opt">(optional, no ID numbers please)</span></span><input type="text" name="note" dir="auto" defaultValue={doc?.note ?? ""} maxLength={200} /></label>
      <div><Submit className="btn" pendingText="Saving…">{doc ? "Save" : "Add date"}</Submit></div>
    </ActionForm>
  );
}
