import type { LeaveRequest } from "@/db/schema";
import { fmtStamp } from "@/lib/time";

/** Who decided what, and who it's waiting on. */
export function Trail({ r, people }: { r: LeaveRequest; people: Map<number, { name: string }> }) {
  const lines: string[] = [];
  const name = (id: number | null, fallback: string) => (id != null ? people.get(id)?.name : undefined) ?? fallback;
  if (r.managerAction)
    lines.push(`${r.managerAction === "approved" ? "Approved" : "Declined"} by ${name(r.managerId, "manager")} (manager) · ${fmtStamp(r.managerAt)}${r.managerComment ? ` · “${r.managerComment}”` : ""}`);
  if (r.ceoAction && r.ceoComment !== "Own request")
    lines.push(`${r.ceoAction === "approved" ? "Approved" : "Declined"} by ${name(r.ceoId, "CEO")} (CEO) · ${fmtStamp(r.ceoAt)}${r.ceoComment ? ` · “${r.ceoComment}”` : ""}`);
  if (r.status === "pending_manager") lines.push(`Waiting for ${name(r.managerId, "the manager")}`);
  if (r.status === "pending_ceo") lines.push("Waiting for the CEO's final approval");
  if (!lines.length) return null;
  return <div className="trail muted">{lines.map((l, i) => <span key={i}>{l}</span>)}</div>;
}
