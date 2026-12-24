import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { Avatar, Brand } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { NavTabs, BottomNav, type Tab } from "@/components/NavTabs";
import { ToastHost } from "@/components/toast";
import { BackButton } from "@/components/BackButton";
import { PrefsProvider } from "@/components/Prefs";
import { CustomizeButton } from "@/components/Customize";
import { normalizePrefs } from "@/lib/prefs";
import { LogoutForm } from "@/components/LogoutForm";
import { requireUser, roleLabel, seesEveryone, tracksAttendance, runsHr } from "@/lib/auth";
import { approvalCount, directReportIds, getSettings } from "@/lib/data";
import { unreadCount } from "@/lib/notify";
import { getDb, schema } from "@/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Start the settings lookup now: pages need it too and share this request's result.
  void getSettings();
  const u = await requireUser();
  const fixer = u.isHr;
  const db = await getDb();
  const [reports, ceoWaiting, unread, fixes, signups] = await Promise.all([
    directReportIds(u.id),
    u.isCeo ? approvalCount(u) : Promise.resolve(0),
    unreadCount(u.id),
    fixer ? db.select({ id: schema.punchFixes.id }).from(schema.punchFixes).where(and(eq(schema.punchFixes.status, "pending"))).then((r) => r.length) : Promise.resolve(0),
    u.isAdmin ? db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.approved, false)).then((r) => r.length) : Promise.resolve(0),
  ]);
  const approver = u.isCeo || reports.length > 0;
  const waiting = u.isCeo ? ceoWaiting : approver ? await approvalCount(u) : 0;

  const tabs: Tab[] = [
    { href: "/", label: "Home", icon: "home" },
    { href: "/calendar", label: "Calendar", icon: "calendar" },
    ...(tracksAttendance(u) || seesEveryone(u) ? [{ href: "/attendance", label: "Attendance", icon: "clock", count: fixes } as Tab] : []),
    { href: "/break", label: approver ? "Break" : "Break room", icon: "spark" }, // shorter so approvers' extra tab fits
    { href: "/announcements", label: "News", icon: "megaphone" },
    ...(approver ? [{ href: "/approvals", label: "Approvals", icon: "check", count: waiting } as Tab] : []),
    ...(seesEveryone(u) ? [{ href: "/team", label: "Team", icon: "people" } as Tab] : []),
    // HR, admins, the CEO and the owner see everyone here; employees see only themselves.
    ...(tracksAttendance(u) || seesEveryone(u) ? [{ href: "/payroll", label: "Leek wa el 3aleek", icon: "sheet" } as Tab] : []),
    ...(u.isAdmin ? [{ href: "/people", label: "People", icon: "people", count: signups } as Tab, { href: "/settings", label: "Settings", icon: "gear" } as Tab] : []),
  ];
  // Phones get the four most-used destinations at the bottom; the rest live in the account menu.
  const find = (href: string) => tabs.find((t) => t.href === href) ?? tabs.find((t) => t.href === "/announcements")!;
  const breakTab: Tab = { href: "/break", label: "Break", icon: "spark" };
  const alerts: Tab = { href: "/notifications", label: "Alerts", icon: "bell", count: unread };
  // People who punch get the punch button in the middle (alerts stay on the bell at the top).
  const punch: Tab = { href: "/#punch", label: "Punch in or out", icon: "scan" };
  const bottom: Tab[] = tracksAttendance(u)
    ? approver
      ? [find("/"), find("/attendance"), punch, find("/approvals"), breakTab]
      : [find("/"), find("/calendar"), punch, find("/attendance"), breakTab]
    : approver
      ? [find("/"), find("/attendance"), find("/approvals"), breakTab, alerts]
      : [find("/"), find("/calendar"), find("/attendance"), breakTab, alerts];
  // Admin pages live in the account menu, so the top bar fits on one row.
  const adminLinks = tabs.filter((t) => t.href === "/people" || t.href === "/settings");
  const navTabs = tabs.filter((t) => !adminLinks.includes(t));
  const extra = navTabs.filter((t) => !bottom.some((b) => b.href === t.href));

  return (
    <PrefsProvider initial={normalizePrefs(u.prefs)}>
      <header className="top">
        <div className="top-in">
          <Brand />
          <NavTabs tabs={navTabs} />
          <div className="me">
            <Link prefetch={false} href="/notifications" className="bell" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3a6 6 0 0 0-6 6v3.6L4.3 15.4A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .9-1.6L18 12.6V9a6 6 0 0 0-6-6Zm0 18a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 21Z" fill="currentColor" /></svg>
              {unread ? <span className="count">{unread > 9 ? "9+" : unread}</span> : null}
            </Link>
            <details className="menu">
              <summary aria-label="Menu">
                <span className="grid-ico" aria-hidden="true"><i /><i /><i /><i /></span>
                <Avatar name={u.name} photo={avatarUrl(u)} />
                <span className="who">{u.name}<small>{u.title || roleLabel(u)}</small></span>
                {signups ? <span className="count" aria-label={`${signups} waiting for approval`}>{signups}</span> : null}
              </summary>
              <div className="menu-pop">
                <div className="menu-head">
                  <strong>{u.name}</strong>
                  <span className="muted">{u.email ?? `@${u.username}`}{u.title ? ` · ${u.title}` : ""}</span>
                  <span className={"role" + (roleLabel(u) === "Team" ? " team" : roleLabel(u) === "Intern" ? " intern" : "")} style={{ justifySelf: "start" }}>{roleLabel(u)}</span>
                </div>
                {adminLinks.length ? (
                  <div className="menu-links admin-links">
                    {adminLinks.map((t) => <Link prefetch={false} key={t.href} href={t.href}>{t.label}{t.count ? <span className="count">{t.count}</span> : null}</Link>)}
                  </div>
                ) : null}
                {extra.length ? <div className="menu-links only-phone">{extra.map((t) => <Link prefetch={false} key={t.href} href={t.href}>{t.label}</Link>)}</div> : null}
                <div className="menu-links">
                  {runsHr(u) ? <Link prefetch={false} href="/requests">Employee requests</Link> : null}
                  <Link prefetch={false} href="/room">Meeting room</Link>
                  <Link prefetch={false} href="/profile">My profile &amp; photo</Link>
                  <Link prefetch={false} href="/directory">Team directory</Link>
                  <CustomizeButton className="menu-btn" />
                  <Link prefetch={false} href="/download" className="web-only">Get the phone app</Link>
                  <Link prefetch={false} href="/change-password">Change password</Link>
                  <Link prefetch={false} href="/privacy">Privacy policy</Link>
                  <Link prefetch={false} href="/account/delete">Delete my account</Link>
                  <LogoutForm />
                </div>
              </div>
            </details>
            <Link prefetch={false} href="/profile" className="me-photo" aria-label="My profile"><Avatar name={u.name} photo={avatarUrl(u)} /></Link>
          </div>
        </div>
      </header>
      <main className="wrap"><BackButton /><div className="route">{children}</div></main>
      <BottomNav tabs={bottom} />
      <ToastHost />
    </PrefsProvider>
  );
}
