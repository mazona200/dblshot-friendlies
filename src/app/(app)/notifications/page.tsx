import Link from "next/link";
import { SplitText } from "@/components/motion";
import { requireUser } from "@/lib/auth";
import { recentNotifications } from "@/lib/notify";
import { fmtStamp } from "@/lib/time";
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
      <AlertPrefs />
      {notes.length ? (
        <ul className="notes">
          {notes.map((n) => {
            const body = (
              <>
                <span className="dotc" aria-hidden="true" />
                <strong>{n.title}</strong>
                <time dateTime={n.createdAt.toISOString()}>{fmtStamp(n.createdAt)}</time>
                {n.body ? <p>{n.body}</p> : null}
              </>
            );
            const cls = `note ${n.tone}${n.readAt ? "" : " unread"}`;
            return <li key={n.id}>{n.href ? <Link prefetch={false} href={n.href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
          })}
        </ul>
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
