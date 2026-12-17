"use client";
/* eslint-disable @next/next/no-img-element */

import { useMemo, useState } from "react";
import Link from "next/link";

export type PersonRow = { id: number; name: string; sub: string; initials: string; photo: string | null; role: string; isTeamRole: boolean; teams?: string; team: string | null; route: string; active: boolean; manager: boolean };

/** Searchable directory: each person opens their own page. */
export function PeopleSearch({ rows }: { rows: PersonRow[] }) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"active" | "all">("active");
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (show === "all" || r.active) && (!t || `${r.name} ${r.sub} ${r.team ?? ""} ${r.teams ?? ""} ${r.role}`.toLowerCase().includes(t)));
  }, [rows, q, show]);
  const hidden = rows.filter((r) => !r.active).length;

  // One cluster per team, alphabetical; people without a team come last.
  const groups = useMemo(() => {
    const m = new Map<string, PersonRow[]>();
    for (const r of list) {
      const key = r.team?.trim() || "";
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(r);
    }
    return [...m.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  }, [list]);

  return (
    <div className="card block people-dir">
      <div className="people-tools">
        <label className="search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 4.03 11.6l4.43 4.43 1.42-1.42-4.43-4.43A6.5 6.5 0 0 0 10.5 4Zm0 2a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Z" fill="currentColor" /></svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or team" aria-label="Search people" />
        </label>
        {hidden ? (
          <div className="cz-seg" role="tablist" aria-label="Who to show">
            <button type="button" role="tab" className="cz-opt" aria-selected={show === "active"} onClick={() => setShow("active")}>Active</button>
            <button type="button" role="tab" className="cz-opt" aria-selected={show === "all"} onClick={() => setShow("all")}>All ({rows.length})</button>
          </div>
        ) : null}
      </div>
      {list.length ? (
        <div className="team-clusters">
          {groups.map(([team, members]) => (
            <section key={team || "none"} className={"team-cluster" + (team ? "" : " no-team")} aria-label={team || "No team yet"}>
              <header className="tc-head">
                <span className="tc-dot" aria-hidden="true" />
                <h2>{team || "No team yet"}</h2>
                <span className="tc-count">{members.length}</span>
                {members.some((m) => m.manager) ? <span className="tc-lead">Manager: {members.filter((m) => m.manager).map((m) => m.name.split(" ")[0]).join(", ")}</span> : null}
              </header>
              <ul className="people-list">
                {members.map((r, i) => (
                  <li key={r.id} style={{ "--i": i } as React.CSSProperties}>
                    <Link prefetch={false} href={`/people/${r.id}`} transitionTypes={["nav-forward"]} className="person-row">
                      {r.photo ? <img className="initials photo" src={r.photo} alt="" loading="lazy" /> : <span className="initials" aria-hidden="true">{r.initials}</span>}
                      <span className="pr-main">
                        <span className="pr-name">{r.name}{!r.active ? <span className="pill s-withdrawn">Off</span> : null}</span>
                        <small>{r.sub}</small>
                        <span className="pr-tags">
                          <span className={"role" + (r.isTeamRole ? " team" : "")}>{r.role}</span>
                          {r.manager ? <span className="pill s-info">Manager</span> : null}
                          <span className="pr-route">{r.route}</span>
                        </span>
                      </span>
                      <svg className="chev" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="empty">No one matches &ldquo;{q}&rdquo;.</div>
      )}
    </div>
  );
}
