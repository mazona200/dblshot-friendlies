import { redirect } from "next/navigation";
import { SplitText } from "@/components/motion";
import { requireUser, seesEveryone } from "@/lib/auth";
import { allAdjustments, approvalQueue, balanceFor, directReportIds, getSettings, requestsInRange, usersById, type Adjustments } from "@/lib/data";
import { getDb, schema } from "@/db";
import { inArray } from "drizzle-orm";
import { cairoDate, countWorkingDays, fmtDate, fmtDays, fmtDuration, fmtN, fmtRange, fmtStamp } from "@/lib/time";
import { LEAVE_TYPES, leaveTypeOf } from "@/lib/leave";
import { Person } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { DecideForm } from "@/components/DecideForm";
import { Trail } from "@/components/Trail";
import { DayBreakdown } from "@/components/DayBreakdown";
import { RequestDoc } from "@/components/DocUpload";
import { documentsFor } from "@/lib/files";
import { earlyLeaveUsed, pendingEarlyLeaves } from "@/lib/social";
import { EarlyDecide } from "@/components/EarlyLeave";
import { rulesFor } from "@/lib/schedule";

export default async function ApprovalsPage() {
  const u = await requireUser();
  const reports = await directReportIds(u.id);
  if (!u.isCeo && !reports.length) redirect("/");
  const s = await getSettings();
  const [queue, people, earlyQueue] = await Promise.all([approvalQueue(u), usersById(), u.isCeo ? pendingEarlyLeaves() : Promise.resolve([])]);
  const earlyLeft = new Map(await Promise.all(earlyQueue.map(async (e) => [e.id, s.earlyLeaveMinutes - (await earlyLeaveUsed(e.userId, e.workDate)).minutes + e.minutes] as const)));
  const year = cairoDate().slice(0, 4);
  const adjustments = seesEveryone(u) ? await allAdjustments() : new Map<number, Adjustments>();

  const mine = queue.filter((r) => (r.status === "pending_manager" && r.managerId === u.id) || (r.status === "pending_ceo" && u.isCeo));
  const elsewhere = u.isCeo ? queue.filter((r) => r.status === "pending_manager" && r.managerId !== u.id) : [];

  // Balances are private: only the CEO/HR/admins see them, not managers.
  const showBalance = seesEveryone(u);
  const ids = showBalance ? [...new Set(queue.map((r) => r.userId))] : [];
  const db = await getDb();
  const theirs = ids.length ? await db.select().from(schema.leaveRequests).where(inArray(schema.leaveRequests.userId, ids)) : [];

  // clashes: approved time off overlapping each request
  const docs = showBalance ? await documentsFor(queue.map((r) => r.id)) : new Map();
  const range = queue.length ? [queue.reduce((a, r) => (r.startDate < a ? r.startDate : a), queue[0].startDate), queue.reduce((a, r) => (r.endDate > a ? r.endDate : a), queue[0].endDate)] : null;
  const approved = range ? await requestsInRange(range[0], range[1], ["approved"]) : [];

  const Row = ({ r, step }: { r: (typeof queue)[number]; step: string }) => {
    const who = people.get(r.userId);
    const t = leaveTypeOf(r.type);
    const bal = who ? balanceFor(who, theirs.filter((x) => x.userId === r.userId), s, adjustments.get(who.id), Number(year)) : null;
    const left = bal?.left ?? 0;
    const clashes = approved.filter((a) => a.userId !== r.userId && a.type !== "wfh" && a.startDate <= r.endDate && a.endDate >= r.startDate);
    return (
      <li className="lrow hot">
        <div style={{ display: "grid", gap: 6 }}>
          <Person name={who?.name ?? "Unknown"} sub={who?.title ?? undefined} photo={who ? avatarUrl(who) : null} />
          {showBalance ? <small className="num">{fmtN(left)} of {bal ? fmtN(bal.allowance) : "–"} annual days left</small> : null}
        </div>
        <div style={{ display: "grid", gap: 7 }}>
          <div className="req-line">
            <span className="tchip" data-t={t}>{LEAVE_TYPES[t].label}</span>
            <span className="req-dates">{fmtRange(r.startDate, r.endDate)}</span>
            <span className="req-days">{fmtDays(countWorkingDays(r.startDate, r.endDate, r.half, rulesFor(s, who)))}</span>
          </div>
          {r.note ? <p className="req-note">{r.note}</p> : null}
          <DayBreakdown start={r.startDate} end={r.endDate} half={r.half} rules={rulesFor(s, who)} companyWeekend={s.weekend} />
          {docs.get(r.id) ? <RequestDoc id={r.id} doc={docs.get(r.id)!} canEdit={false} sick={r.type === "sick"} /> : null}
          <Trail r={r} people={people} />
          {clashes.length ? (
            <p className="msg" style={{ color: "var(--warn)" }}>
              Also off then: {clashes.map((c) => people.get(c.userId)?.name ?? "someone").join(", ")}
            </p>
          ) : null}
          <span className="sent">Sent {fmtStamp(r.createdAt)} · {step}</span>
        </div>
        <DecideForm id={r.id} approveLabel={r.status === "pending_ceo" || u.isCeo ? "Final approve" : "Approve, send to CEO"} />
      </li>
    );
  };

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">{u.isCeo ? "CEO · final approval" : "Manager"}</span><SplitText text="Approvals" /></div>
      </div>
      {earlyQueue.length ? (
        <>
          <div className="block-head"><h2>Early leave &amp; late arrival</h2><span className="muted">{earlyQueue.length}</span></div>
          <ul className="ledger">
            {earlyQueue.map((e) => {
              const who = people.get(e.userId);
              return (
                <li key={e.id} className="lrow hot">
                  <Person name={who?.name ?? "Unknown"} sub={who?.title ?? undefined} photo={who ? avatarUrl(who) : null} />
                  <div style={{ display: "grid", gap: 7 }}>
                    <div className="req-line">
                      <span className="tchip">{e.kind === "late" ? "⏰ Arrive late" : "🚪 Leave early"}</span>
                      <span className="req-dates">{e.workDate === cairoDate() ? "Today" : fmtDate(e.workDate, { year: undefined })}</span>
                      <span className="req-days">{fmtDuration(e.minutes)} {e.kind === "late" ? "late" : "early"}</span>
                    </div>
                    {e.note ? <p className="req-note">{e.note}</p> : null}
                    <span className="sent">Sent {fmtStamp(e.createdAt)} · {fmtDuration(Math.max(0, (earlyLeft.get(e.id) ?? 0)))} of {fmtDuration(s.earlyLeaveMinutes)} left this period before this</span>
                  </div>
                  <EarlyDecide id={e.id} />
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {mine.length ? (
        <ul className="ledger">{mine.map((r) => <Row key={r.id} r={r} step={r.status === "pending_ceo" ? "Waiting for you (final)" : "Waiting for you (manager)"} />)}</ul>
      ) : earlyQueue.length ? null : (
        <div className="empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.png" alt="" />
          <strong>All caught up</strong>
          Nothing is waiting for your decision.
        </div>
      )}
      {elsewhere.length ? (
        <>
          <div className="block-head"><h2>Still with managers</h2><span className="muted">{elsewhere.length}</span></div>
          <ul className="ledger">{elsewhere.map((r) => <Row key={r.id} r={r} step={`With ${people.get(r.managerId ?? -1)?.name ?? "manager"}`} />)}</ul>
        </>
      ) : null}
    </div>
  );
}
