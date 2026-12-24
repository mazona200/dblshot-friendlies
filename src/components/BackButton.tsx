"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const KEY = "app-nav-depth";

/**
 * "‹ Back" at the top of every page except Home. Goes back to the previous page in the app;
 * if the page was opened directly (a link, a notification, the app's first screen), it goes Home.
 * Person pages have their own "‹ People" link, so it hides there.
 */
export function BackButton() {
  const path = usePathname();
  const router = useRouter();

  // Count pages seen in this tab, so we know whether there is somewhere in the app to go back to.
  useEffect(() => {
    try { sessionStorage.setItem(KEY, String(Number(sessionStorage.getItem(KEY) ?? "0") + 1)); } catch {}
  }, [path]);

  if (path === "/" || /^\/people\/.+/.test(path)) return null;

  function back() {
    let depth = 0;
    try { depth = Number(sessionStorage.getItem(KEY) ?? "0"); } catch {}
    if (depth > 1 && window.history.length > 1) {
      try { sessionStorage.setItem(KEY, String(depth - 2)); } catch {} // the next page view adds one back
      router.back();
    } else {
      router.push("/", { transitionTypes: ["nav-back"] });
    }
  }

  return (
    <div className="back-row"><button type="button" className="back-link back-btn" onClick={back} aria-label="Go back">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m15 6-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
      Back
    </button></div>
  );
}
