import Link from "next/link";
import { SplitText } from "@/components/motion";
import { requireUser, tracksAttendance } from "@/lib/auth";
import { activeUsers, punchesInRange, requestsInRange } from "@/lib/data";
import { initials } from "@/components/Brand";
import { avatarUrl } from "@/lib/files";
import { Directory, type DirRow } from "@/components/Extras";
import { cairoDate } from "@/lib/time";
import { planFor } from "@/lib/schedule";

/** Everyone at Dblshot: search, then call, WhatsApp or email. Shows who's in, home or off today. */
export default async function DirectoryPage() {
  const me = await requireUser();
  const today = cairoDate();
  const [people, punches, off] = await Promise.all([activeUsers(), punchesInRange(today, today), requestsInRange(today, today, ["approved"])]);
  const rows: DirRow[] = people
    .filter((p) => p.approved)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => {
      const leave = off.find((r) => r.userId === p.id);
      const ps = punches.filter((x) => x.userId === p.id);
      const open = ps.find((x) => !x.outAt);
      // Teammates see "off" or "home", never the reason.
      const status = !tracksAttendance(p) ? null
        : open ? (open.inPlace === "home" ? "🏠 Working from home" : "🟢 In the office")
        : leave ? (leave.type === "wfh" ? "🏠 Working from home" : "🌴 Off today")
        : planFor(p, today).mode === "off" ? "🌴 Day off"
        : ps.length ? "👋 Left for the day" : null;
      return { id: p.id, name: p.name, title: p.title, team: p.team, email: p.email, phone: p.phone, photo: avatarUrl(p), initials: initials(p.name), status, me: p.id === me.id };
    });
  return (
    <div className="stack-lg">
      <div className="view-head"><div className="titles"><span className="label">{rows.length} people</span><SplitText text="Team directory" /></div></div>
      {!me.phone ? <p className="hint">Add your mobile on <Link prefetch={false} href="/profile">your profile</Link> so teammates can call or WhatsApp you.</p> : null}
      <Directory rows={rows} />
    </div>
  );
}
