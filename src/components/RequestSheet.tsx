"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LeaveType } from "@/lib/leave";
import type { DayRules } from "@/lib/time";
import { RequestForm } from "./RequestForm";

type Props = { rules: DayRules; typeSubs: Record<string, string>; route: string; annualLeft: number; casualLeft: number };

const ACTIONS: { type: LeaveType; title: string; sub: (p: Props) => string; icon: string }[] = [
  { type: "annual", title: "Time off", sub: (p) => p.typeSubs.annual, icon: "M4 19h16M6 15l4-9 3 6 2-3 3 6" },
  { type: "wfh", title: "Work from home", sub: () => "No balance used", icon: "M4 11.5 12 5l8 6.5V20H4z M10 20v-5h4v5" },
  { type: "sick", title: "Sick day", sub: () => "Past dates are fine", icon: "M12 5v14M5 12h14" },
  { type: "casual", title: "Casual day", sub: (p) => p.typeSubs.casual, icon: "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" },
];

/** Big quick-action tiles that open the request form in a sheet. */
export function RequestSheet(props: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<LeaveType>("annual");
  const [opened, setOpened] = useState(0);

  const open = (t: LeaveType) => { setType(t); setOpened((n) => n + 1); ref.current?.showModal(); };
  const close = useCallback(() => ref.current?.close(), []);

  // App icon shortcut "Request time off" opens /?new=request.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") !== "request") return;
    const t = setTimeout(() => { window.history.replaceState(null, "", "/"); setOpened((n) => n + 1); ref.current?.showModal(); }, 300);
    return () => clearTimeout(t);
  }, []);

  // Close when tapping the dimmed backdrop.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClick = (e: MouseEvent) => { if (e.target === d) d.close(); };
    d.addEventListener("click", onClick);
    return () => d.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      <div className="quick-actions" role="group" aria-label="New request">
        {ACTIONS.map((a) => (
          <button key={a.type} type="button" className="qa" data-t={a.type} onClick={() => open(a.type)}>
            <span className="qa-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22"><path d={a.icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
            <span className="qa-text"><b>{a.title}</b><small>{a.sub(props)}</small></span>
          </button>
        ))}
      </div>
      <dialog ref={ref} className="sheet" aria-label="New request">
        <div className="sheet-grip" aria-hidden="true" />
        <button type="button" className="sheet-close" onClick={close} aria-label="Close">×</button>
        <RequestForm key={opened} {...props} initialType={type} onSent={close} />
      </dialog>
    </>
  );
}
