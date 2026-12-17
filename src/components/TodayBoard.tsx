import type { LeaveRequest, Punch, User } from "@/db/schema";
import { cairoTime } from "@/lib/time";
import { avatarUrl } from "@/lib/files";
import { Avatar } from "./Brand";

type Row = { id: number; name: string; photo: string | null; state: "in" | "wfh" | "left" | "off" | "out"; label: string; detail: string };

/**
 * Who's in and who has left today. Everyone sees it, so it only shows
 * status and punch times: never the reason for time off, lateness or hours.
 */
export function todayRows(people: User[], punches: Punch[], leaves: LeaveRequest[]): Row[] {
  const order = { in: 0, wfh: 1, left: 2, off: 3, out: 4 } as const;
  return people
    .map((p): Row => {
      const ps = punches.filter((x) => x.userId === p.id);
      const lv = leaves.find((x) => x.userId === p.id);
      const open = ps.find((x) => !x.outAt);
      const wfh = lv?.type === "wfh";
      const home = wfh || open?.inPlace === "home";
      if (open) return { id: p.id, name: p.name, photo: avatarUrl(p), state: home ? "wfh" : "in", label: home ? "From home" : "In", detail: `since ${cairoTime(ps[0].inAt)}` };
      if (ps.length) return { id: p.id, name: p.name, photo: avatarUrl(p), state: "left", label: "Left", detail: `${cairoTime(ps[0].inAt)} – ${cairoTime(ps.at(-1)!.outAt)}` };
      if (lv && !wfh && !lv.half) return { id: p.id, name: p.name, photo: avatarUrl(p), state: "off", label: "Off today", detail: "" };
      if (wfh) return { id: p.id, name: p.name, photo: avatarUrl(p), state: "out", label: "WFH, not started", detail: "" };
      return { id: p.id, name: p.name, photo: avatarUrl(p), state: "out", label: "Not in yet", detail: "" };
    })
    .sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
}

export function TodayBoard({ rows, meId }: { rows: Row[]; meId: number }) {
  const inCount = rows.filter((r) => r.state === "in" || r.state === "wfh").length;
  return (
    <div className="card block a-in">
      <div className="block-head"><h2>Who&apos;s in today</h2><span className="muted num">{inCount} of {rows.length} in</span></div>
      <ul className="inboard">
        {rows.map((r) => (
          <li key={r.id} data-s={r.state}>
            <span className="ib-av"><Avatar name={r.name} photo={r.photo} className="sm" /><span className="dot" aria-hidden="true" /></span>
            <span className="who">
              <b>{r.id === meId ? "You" : r.name}</b>
              <small>{r.label}{r.detail ? ` · ${r.detail}` : ""}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
