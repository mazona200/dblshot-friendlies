"use client";

import { useEffect } from "react";

/** Brings today into view. False when the calendar isn't on screen yet. */
function go() {
  const el = document.getElementById("today");
  const r = el?.getBoundingClientRect();
  if (!el || !r?.height) return false;
  const phone = window.matchMedia("(max-width: 760px)").matches;
  // On a laptop the month usually fits, so only move when today is out of sight.
  if (phone || r.top < 80 || r.bottom > window.innerHeight) el.scrollIntoView({ block: phone ? "start" : "center", behavior: "instant" });
  return true;
}

/** Opens the calendar on today instead of the 1st, and gives a button back to it. */
export function ToToday() {
  useEffect(() => {
    // The router scrolls to the top on arrival; go to today right after that, once the page is showing.
    let tries = 0;
    const t = setInterval(() => { if (go() || ++tries > 25) clearInterval(t); }, 120);
    return () => clearInterval(t);
  }, []);
  return <button type="button" className="btn to-today" onClick={go}>Today</button>;
}
