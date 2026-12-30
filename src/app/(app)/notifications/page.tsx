import { SplitText } from "@/components/motion";
import { requireUser } from "@/lib/auth";
import { recentNotifications } from "@/lib/notify";
import { getSettings } from "@/lib/data";
import { fmtStamp } from "@/lib/time";
import { NoteList } from "@/components/NoteList";
import { MarkRead } from "@/components/MarkRead";
import { PushCard } from "@/components/pwa";
import { AlertPrefs } from "@/components/AlertPrefs";

export default async function NotificationsPage() {
  const u = await requireUser();
  const notes = await recentNotifications(u.id);
  const unread = notes.filter((n) => !n.readAt).length;
  return (
    <div className="stack-lg">
      <div className="view-head">
        <div className="titles"><span className="label">Updates</span><SplitText text="Notifications" /></div>
        {unread ? <span className="muted">{unread} new</span> : null}
      </div>
      <PushCard />
      <AlertPrefs off={(await getSettings()).alertsOff} />
      {notes.length ? (
        <NoteList notes={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, href: n.href, tone: n.tone, unread: !n.readAt, iso: n.createdAt.toISOString(), when: fmtStamp(n.createdAt) }))} />
      ) : (
        <div className="empty">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/mark.png" alt="" />
          <strong>Nothing yet</strong>
          You&apos;ll hear here when a request is approved or declined, and when something needs your decision.
        </div>
      )}
      {unread ? <MarkRead /> : null}
    </div>
  );
}
