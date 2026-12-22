import { Suspense } from "react";
import { DailyReads, DailyReadsLoading } from "@/components/DailyReads";
import { SplitText } from "@/components/motion";
import { requireUser } from "@/lib/auth";
import { recentAnnouncements, usersById } from "@/lib/data";
import { Person } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { fmtStamp } from "@/lib/time";
import { AnnouncementComposer, AnnouncementTools } from "@/components/Announcements";

export default async function AnnouncementsPage() {
  const u = await requireUser();
  const canPost = u.isAdmin || u.isCeo || u.isHr;
  const [items, people] = await Promise.all([recentAnnouncements(), usersById()]);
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
    </div>
  );
}
