"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export type Tab = { href: string; label: string; icon: keyof typeof ICONS; count?: number };

const ICONS = {
  home: "M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-8.5Z",
  calendar: "M7 3v2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2V3h-2v2H9V3H7Zm-2 7h14v9H5v-9Z",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm1 4v5.2l3.6 2.1-1 1.7L11 13.3V7h2Z",
  check: "M9.5 16.2 5.3 12l-1.4 1.4 5.6 5.6 11-11-1.4-1.4-9.6 9.6Z",
  people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20c0-3.3 3.1-6 7-6s7 2.7 7 6H2Zm15.5 0c0-2-.8-3.8-2.2-5.1A6 6 0 0 1 22 20h-4.5Z",
  sheet: "M6 3h9l5 5v13H6V3Zm8 1.5V9h4.5L14 4.5ZM8 12v2h8v-2H8Zm0 4v2h8v-2H8Z",
  gear: "M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.4 4.6.1-1.1-.1-1.1 2-1.6-2-3.4-2.4 1a8 8 0 0 0-1.9-1.1L15.8 3h-4l-.4 2.7a8 8 0 0 0-1.9 1.1l-2.4-1-2 3.4 2 1.6L7 12l.1 1.1-2 1.6 2 3.4 2.4-1a8 8 0 0 0 1.9 1.1l.4 2.8h4l.4-2.8a8 8 0 0 0 1.9-1.1l2.4 1 2-3.4-2.1-1.6Z",
  spark: "M12 2l2.2 6.3L20 9l-4.8 3.9L16.6 20 12 16.4 7.4 20l1.4-7.1L4 9l5.8-.7L12 2Z",
  bell: "M12 3a6 6 0 0 0-6 6v3.6L4.3 15.4A1 1 0 0 0 5.2 17h13.6a1 1 0 0 0 .9-1.6L18 12.6V9a6 6 0 0 0-6-6Zm0 18a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 21Z",
  scan: "M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M7.5 12h9",
  megaphone: "M3 10v4a1 1 0 0 0 1 1h2l4 4V5L6 9H4a1 1 0 0 0-1 1Zm9-4.5v13l7 3V2.5l-7 3Zm9 4.5h1v4h-1z",
};

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function NavTabs({ tabs }: { tabs: Tab[] }) {
  const path = usePathname();
  // Close the account menu after navigating.
  useEffect(() => {
    document.querySelectorAll("details.menu[open]").forEach((d) => d.removeAttribute("open"));
  }, [path]);
  return (
    <nav className="tabs" aria-label="Sections">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} className="tab" aria-current={isActive(path, t.href) ? "page" : undefined}>
          {t.label}
          {t.count ? <span className="count">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function BottomNav({ tabs }: { tabs: Tab[] }) {
  const path = usePathname();
  return (
    <nav className="bottom-nav" aria-label="Sections">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} prefetch={true} className={t.icon === "scan" ? "nav-punch" : undefined} onClick={t.icon === "scan" && path === "/" ? () => document.getElementById("punch")?.scrollIntoView({ behavior: "smooth", block: "start" }) : undefined} aria-current={isActive(path, t.href) ? "page" : undefined}>
          <span className="ico">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">{t.icon === "scan" ? <path d={ICONS.scan} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /> : <path d={ICONS[t.icon]} fill="currentColor" />}</svg>
            {t.count ? <span className="count">{t.count > 9 ? "9+" : t.count}</span> : null}
          </span>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
