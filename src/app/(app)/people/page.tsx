import { teamsOf } from "@/lib/teams";
import { redirect } from "next/navigation";
import { SplitText } from "@/components/motion";
import { requireUser, roleLabel } from "@/lib/auth";
import { allUsers, pendingUsers } from "@/lib/data";
import { approveAccount, declineAccount } from "@/app/actions";
import { ActionForm, Submit } from "@/components/forms";
import { Person } from "@/components/Brand";
import Link from "next/link";
import { initials } from "@/components/Brand";
import { PeopleSearch, type PersonRow } from "@/components/PeopleSearch";
import { avatarUrl } from "@/lib/files";
import { ManagerSelect, routeText } from "./shared";

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const me = await requireUser();
  if (!me.isAdmin) redirect("/");
  const [people, pending] = await Promise.all([allUsers(), pendingUsers()]);
  const deleted = (await searchParams).deleted?.slice(0, 80);
  const active = people.filter((p) => p.active);
  const byId = new Map(people.map((p) => [p.id, p]));
  const ceo = active.find((p) => p.isCeo);
  const managers = new Set(people.map((p) => p.managerId).filter(Boolean));
  const rows: PersonRow[] = people.map((p) => ({
    id: p.id,
    name: p.name,
    sub: `${p.email ?? "@" + p.username}${p.title ? " · " + p.title : ""}`,
    initials: initials(p.name),
    photo: avatarUrl(p),
    role: p.isAdmin && (p.isCeo || p.isHr) ? `${roleLabel(p)} · Admin` : roleLabel(p),
    isTeamRole: roleLabel(p) === "Team",
    team: p.team,
    teams: teamsOf(p).join(" "),
    route: p.isCeo ? routeText(p, byId) : `Requests: ${routeText(p, byId)}`,
    active: p.active,
    manager: managers.has(p.id),
  }));

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">Admin · {active.length} active</span><SplitText text="People" /></div>
        <div className="row-wrap">
        <Link prefetch={false} href="/teams" transitionTypes={["nav-forward"]} className="btn">Manage teams</Link>
        <Link prefetch={false} href="/people/new" transitionTypes={["nav-forward"]} className="btn primary">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z" fill="currentColor" /></svg>
          Add person
        </Link>
        </div>
      </div>
      {deleted ? <div className="ok-line" role="status">{deleted}&apos;s account was deleted.</div> : null}
      {!ceo ? <div className="warn-line">No CEO is set yet. Tick &ldquo;CEO&rdquo; on one person so requests can get final approval.</div> : null}

      {pending.length ? (
        <div className="stack">
          <div className="block-head"><h2>Waiting for approval</h2><span className="count">{pending.length}</span></div>
          <ul className="ledger">
            {pending.map((p) => (
              <li key={p.id} className="lrow hot">
                <div style={{ display: "grid", gap: 6 }}>
                  <Person name={p.name} sub={p.email ?? `@${p.username}`} photo={avatarUrl(p)} />
                  <small>Signed up {p.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Cairo" })}</small>
                </div>
                <ActionForm action={approveAccount} className="stack">
                  <input type="hidden" name="id" value={p.id} />
                  <div className="grid2">
                    <label className="field"><span>Job title</span><input type="text" name="title" defaultValue={p.title ?? ""} /></label>
                    <label className="field"><span>Manager (first approval)</span><ManagerSelect people={active} value={null} /></label>
                  </div>
                  <label className="check"><input type="checkbox" name="isHr" /> HR (sees everyone&apos;s private data)</label>
                  <div><Submit className="btn ok" pendingText="Approving…">Approve account <span className="arr" aria-hidden="true">→</span></Submit></div>
                </ActionForm>
                <ActionForm action={declineAccount}>
                  <input type="hidden" name="id" value={p.id} />
                  <p className="hint" style={{ marginBottom: 8 }}>Don&apos;t recognise them? Declining deletes the request.</p>
                  <Submit className="btn bad sm" pendingText="Declining…">Decline</Submit>
                </ActionForm>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <PeopleSearch rows={rows} />
    </div>
  );
}
