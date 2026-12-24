import { rulesFor } from "@/lib/schedule";
import Link from "next/link";
import { SplitText } from "@/components/motion";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser, seesEveryone } from "@/lib/auth";
import { allAdjustments, balanceFor, getSettings, usageFor, usersById } from "@/lib/data";
import { cairoDate, countWorkingDays, fmtDays, fmtN, fmtRange, fmtStamp } from "@/lib/time";
import { LEAVE_TYPES, STATUS_CLASS, STATUS_LABEL, leaveTypeOf } from "@/lib/leave";
import { Person } from "@/components/Brand";
import { RequestDoc } from "@/components/DocUpload";
import { documentsFor } from "@/lib/files";
import { avatarUrl } from "@/lib/files";
import { Trail } from "@/components/Trail";
import { teamsOf } from "@/lib/teams";
import { runsDesk } from "@/lib/desk";
import { addDays } from "@/lib/time";

const FILTERS = [
  { key: "waiting", label: "Waiting" },
  { key: "upcoming", label: "Upcoming" },
  { key: "all", label: "All" },
] as const;

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const u = await requireUser();
  if (!seesEveryone(u)) redirect("/");
  const sp = await searchParams;
  const show = FILTERS.some((f) => f.key === sp.show) ? sp.show! : "waiting";
  const s = await getSettings();
  const db = await getDb();
  const [all, people, adjustments] = await Promise.all([
    db.select().from(schema.leaveRequests).orderBy(desc(schema.leaveRequests.startDate)).limit(1000),
    usersById(),
    allAdjustments(),
  ]);
  const today = cairoDate();
  const year = today.slice(0, 4);
  const list =
    show === "waiting" ? all.filter((r) => r.status === "pending_manager" || r.status === "pending_ceo").reverse()
    : show === "upcoming" ? all.filter((r) => r.status === "approved" && r.endDate >= today).reverse()
    : all.slice(0, 300);
  const docs = await documentsFor(list.map((r) => r.id));
  const waitingCount = all.filter((r) => r.status === "pending_manager" || r.status === "pending_ceo").length;
  const readOnly = !u.isCeo;

  // balances overview
  const balances = [...people.values()].filter((p) => p.active && !p.isOwner && !p.noAttendance).map((p) => {
    const mine = all.filter((r) => r.userId === p.id);
    const usage = usageFor(mine, rulesFor(s, p), year);
    const bal = balanceFor(p, mine, s, adjustments.get(p.id), Number(year));
    return { p, usage, left: bal.left, total: bal.allowance, carried: bal.carried, used: bal.used };
  });
  const approved = all.filter((r) => r.status === "approved");
  const offToday = new Set(approved.filter((r) => r.type !== "wfh" && r.startDate <= today && r.endDate >= today).map((r) => r.userId)).size;
  const wfhToday = new Set(approved.filter((r) => r.type === "wfh" && r.startDate <= today && r.endDate >= today).map((r) => r.userId)).size;
  const next30 = approved.filter((r) => r.type !== "wfh" && r.startDate > today && r.startDate <= addDays(today, 30)).length;
  const daysUsed = balances.reduce((a, b) => a + Math.max(0, b.used), 0);
  const daysLeft = balances.reduce((a, b) => a + Math.max(0, b.left), 0);
  const low = balances.filter((b) => b.total > 0 && b.left <= 2).length;
  const dash = (n: number) => (n ? fmtN(n) : <span className="zero">–</span>);
  const emptyText: Record<string, [string, string]> = {
    waiting: ["All caught up", "No requests are waiting for approval right now."],
    upcoming: ["No upcoming time off", "Nobody has approved leave coming up."],
    all: ["No requests yet", "Requests will show up here once people send them."],
  };

  return (
    <div className="stack-lg">
      <div className="view-head team-head">
        <div className="titles">
          <span className="label">{readOnly ? "View only" : "Overview"}</span>
          <SplitText text="Team" />
        </div>
        <div className="row-wrap">
          {runsDesk(u) ? <Link prefetch={false} href="/requests" transitionTypes={["nav-forward"]} className="btn">Requests by employee</Link> : null}
          <Link prefetch={false} href="/teams" transitionTypes={["nav-forward"]} className="btn">Manage teams</Link>
        </div>
      </div>

      <div className="team-kpis">
        <Link prefetch={false} href="/team?show=waiting" className={"kpi" + (waitingCount ? " hot" : "")}><b className="num">{waitingCount}</b><span>Waiting for approval</span></Link>
        <div className="kpi"><b className="num">{offToday}</b><span>Off today{wfhToday ? ` · ${wfhToday} WFH` : ""}</span></div>
        <Link prefetch={false} href="/team?show=upcoming" className="kpi"><b className="num">{next30}</b><span>Leaves in the next 30 days</span></Link>
        <div className="kpi"><b className="num">{fmtN(daysUsed)}</b><span>Annual days used · {fmtN(daysLeft)} left</span></div>
      </div>

      <section className="stack">
        <div className="block-head team-sec">
          <h2>Requests</h2>
          <div className="seg" role="group" aria-label="Filter requests">
            {FILTERS.map((f) => (
              <Link prefetch={false} key={f.key} href={`/team?show=${f.key}`} aria-current={show === f.key ? "true" : undefined}>
                {f.label}{f.key === "waiting" && waitingCount ? ` (${waitingCount})` : ""}
              </Link>
            ))}
          </div>
        </div>
      {list.length ? (
        <ul className="ledger">
          {list.map((r) => {
            const who = people.get(r.userId);
            const t = leaveTypeOf(r.type);
            return (
              <li key={r.id} className="lrow">
                <Person name={who?.name ?? "Unknown"} sub={who?.title ?? undefined} photo={who ? avatarUrl(who) : null} />
                <div style={{ display: "grid", gap: 7 }}>
                  <div className="req-line">
                    <span className="tchip" data-t={t}>{LEAVE_TYPES[t].label}</span>
                    <span className="req-dates">{fmtRange(r.startDate, r.endDate)}</span>
                    <span className="req-days">{fmtDays(countWorkingDays(r.startDate, r.endDate, r.half, rulesFor(s, who)))}</span>
                  </div>
                  {r.note ? <p className="req-note">{r.note}</p> : null}
                  <span className="sent">Sent {fmtStamp(r.createdAt)}</span>
                </div>
                <div style={{ display: "grid", gap: 8, justifyItems: "start" }}>
                  <span className={"pill " + STATUS_CLASS[r.status]}>{STATUS_LABEL[r.status]}</span>
                  <Trail r={r} people={people} />
                  {docs.get(r.id) ? <RequestDoc id={r.id} doc={docs.get(r.id)!} canEdit={false} sick={r.type === "sick"} /> : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty team-empty"><span className="team-empty-ico" aria-hidden="true">{show === "waiting" ? "✓" : "🗓️"}</span><span><strong>{emptyText[show][0]}</strong>{emptyText[show][1]}</span></div>
      )}
      </section>

      <div className="card block">
        <div className="block-head">
          <h2>Leave balances · {year}</h2>
          <span className="muted">{balances.length} people{low ? ` · ${low} running low` : ""} · annual includes casual</span>
        </div>
        <div className="table-wrap stack-on-phone bal-table" style={{ border: 0 }}>
          <table>
            <thead><tr><th>Employee</th><th>Annual</th><th>Casual</th><th>Sick</th><th>WFH</th><th>Unpaid</th><th>Waiting</th></tr></thead>
            <tbody>
              {balances.map(({ p, usage, left, total, carried }) => {
                const pct = total > 0 ? Math.max(0, Math.min(100, (left / total) * 100)) : 0;
                const tone = left < 0 ? "over" : total > 0 && left <= 2 ? "low" : "";
                return (
                  <tr key={p.id}>
                    <td><Person name={p.name} sub={teamsOf(p).join(", ") || p.title || undefined} small photo={avatarUrl(p)} /></td>
                    <td data-label="Annual">
                      <div className={"bal-cell " + tone}>
                        <span className="bal-nums"><b>{fmtN(left)}</b><small>of {fmtN(total)} left</small></span>
                        <span className="bal-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                        {carried ? <small className="muted">{carried > 0 ? "+" : ""}{fmtN(carried)} carried</small> : null}
                      </div>
                    </td>
                    <td data-label="Casual">{dash(usage.casual)}</td><td data-label="Sick">{dash(usage.sick)}</td><td data-label="WFH">{dash(usage.wfh)}</td><td data-label="Unpaid">{dash(usage.unpaid)}</td>
                    <td data-label="Waiting">{usage.pending ? <span className="pill s-pending">{usage.pending}</span> : <span className="zero">–</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
