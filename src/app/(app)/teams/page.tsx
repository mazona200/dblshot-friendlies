import { redirect } from "next/navigation";
import { SplitText } from "@/components/motion";
import { requireUser, seesEveryone } from "@/lib/auth";
import { activeUsers } from "@/lib/data";
import { Person } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { AddToTeam, MoveTeam, NewTeam, RemoveFromTeam, RenameTeam } from "@/components/TeamTools";
import { allTeams, teamsOf } from "@/lib/teams";

export default async function TeamsPage() {
  const me = await requireUser();
  if (!seesEveryone(me)) redirect("/");
  const people = await activeUsers();
  const teams = allTeams(people);
  const lite = people.map((p) => ({ id: p.id, name: p.name, team: teamsOf(p).join(", ") || null }));
  const loose = people.filter((p) => !teamsOf(p).length);

  // In a team's card: the main team gets the "move" picker; an extra team shows "Also here".
  const memberRow = (p: (typeof people)[number], t: string | null) => (
    <li key={p.id} className="team-member">
      <Person name={p.name} sub={p.title ?? undefined} small photo={avatarUrl(p)} />
      {t && p.team !== t ? <span className="pill s-info" title={`Main team: ${p.team ?? "none"}`}>Also here</span> : <MoveTeam userId={p.id} team={p.team} teams={teams} name={p.name} />}
      {t ? <RemoveFromTeam userId={p.id} name={p.name} team={t} /> : null}
    </li>
  );

  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">{teams.length} teams · {people.length} people</span><SplitText text="Teams" /></div>
      </div>

      <div className="card block">
        <div className="block-head"><h2>Start a new team</h2></div>
        <NewTeam people={lite} />
      </div>

      <div className="team-grid">
        {teams.map((t) => {
          const members = people.filter((p) => teamsOf(p).includes(t));
          return (
            <section key={t} className="card block team-card">
              <div className="block-head">
                <h2>{t}</h2>
                <span className="count">{members.length}</span>
                <RenameTeam team={t} />
              </div>
              <ul className="team-members">{members.map((p) => memberRow(p, t))}</ul>
              <AddToTeam team={t} people={lite.filter((p) => !members.some((m) => m.id === p.id))} />
            </section>
          );
        })}
        {loose.length ? (
          <section className="card block team-card loose">
            <div className="block-head"><h2>No team</h2><span className="count">{loose.length}</span></div>
            <ul className="team-members">{loose.map((p) => memberRow(p, null))}</ul>
          </section>
        ) : null}
      </div>
    </div>
  );
}
