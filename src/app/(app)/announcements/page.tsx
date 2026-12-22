import { Suspense } from "react";
import { DailyReads, DailyReadsLoading } from "@/components/DailyReads";
import { SplitText } from "@/components/motion";
import { requireUser } from "@/lib/auth";
import { activeUsers, recentAnnouncements, usersById } from "@/lib/data";
import { pollsFor, recentKudos } from "@/lib/social";
import { KudosForm, KudosRemove, PollBox, PollComposer } from "@/components/Social";
import { fmtDate } from "@/lib/time";
import { Person } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { fmtStamp } from "@/lib/time";
import { AnnouncementComposer, AnnouncementTools } from "@/components/Announcements";

export default async function AnnouncementsPage() {
  const u = await requireUser();
  const canPost = u.isAdmin || u.isCeo || u.isHr;
  const [items, people, polls, kudos, team] = await Promise.all([recentAnnouncements(), usersById(), pollsFor(u.id, 30), recentKudos(60), activeUsers()]);
  const boss = u.isAdmin || u.isCeo || u.isHr;
  const first = (id: number | null) => (id ? people.get(id)?.name.split(" ")[0] ?? "Someone" : "Someone");
  return (
    <div className="stack-lg">
      <div className="view-head"><div className="titles"><span className="label">Dblshot</span><SplitText text="Announcements" /></div></div>
      {canPost ? <AnnouncementComposer /> : null}
      {items.length ? (
        <ul className="ann-list">
          {items.map((a) => {
            const who = a.authorId ? people.get(a.authorId) : undefined;
            return (
              <li key={a.id} className={"card block ann" + (a.pinned ? " pinned" : "")}>
                <div className="ann-head">
                  <Person name={who?.name ?? "Dblshot"} sub={fmtStamp(a.createdAt)} small photo={who ? avatarUrl(who) : null} />
                  {a.pinned ? <span className="pill s-info">📌 Pinned</span> : null}
                </div>
                <h2>{a.title}</h2>
                <p className="ann-body">{a.body}</p>
                {canPost ? <AnnouncementTools id={a.id} pinned={a.pinned} /> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.png" alt="" />
          <strong>No announcements yet</strong>
          {canPost ? "Post the first one above. Everyone will see it here and on their home screen." : "Company news from HR and management will show up here."}
        </div>
      )}
      <Suspense fallback={<DailyReadsLoading />}><DailyReads /></Suspense>
      <section id="polls" className="stack">
        <div className="block-head"><h2>Polls</h2><span className="muted">{polls.filter((p) => p.open).length} open</span></div>
        <PollComposer />
        {polls.length ? polls.map((p) => (
          <div key={p.id} className="card block">
            <PollBox p={{ id: p.id, question: p.question, options: p.options, counts: p.counts, total: p.total, mine: p.mine, open: p.open, closed: p.closed,
              closesLabel: p.closesOn ? (p.open ? `closes ${fmtDate(p.closesOn, { year: undefined })}` : null) : null,
              byLine: `Asked by ${first(p.authorId)}`, canManage: p.authorId === u.id || boss }} />
          </div>
        )) : <div className="empty">No polls yet. Ask the team something above.</div>}
      </section>

      <section id="kudos" className="stack">
        <div className="block-head"><h2>Kudos wall</h2><span className="muted">{kudos.length ? `${kudos.length} recent` : ""}</span></div>
        <div className="card block"><KudosForm people={team.filter((p) => p.id !== u.id).map((p) => ({ id: p.id, name: p.name }))} /></div>
        {kudos.length ? (
          <ul className="kudos-wall">
            {kudos.map((k) => {
              const to = people.get(k.toId);
              return (
                <li key={k.id} className="card block kudo">
                  <span className="kudos-emoji big" aria-hidden="true">{k.emoji}</span>
                  <div className="kudo-body">
                    <Person name={to?.name ?? "Teammate"} sub={`from ${first(k.fromId)} · ${fmtStamp(k.createdAt)}`} small photo={to ? avatarUrl(to) : null} />
                    <p>{k.message}</p>
                  </div>
                  {k.fromId === u.id || boss ? <KudosRemove id={k.id} /> : null}
                </li>
              );
            })}
          </ul>
        ) : <div className="empty">No kudos yet. Thank someone for something they did this week.</div>}
      </section>
    </div>
  );
}
