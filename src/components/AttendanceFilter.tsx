"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

type Opt = { id: number; name: string; team: string | null };

/** Pick "Everyone", yourself, or one person; the page reloads showing only them. */
export function AttendanceFilter({ value, meId, people, month }: { value: string; meId: number | null; people: Opt[]; month: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const teams = [...new Set(people.map((p) => p.team ?? ""))].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  return (
    <label className={"att-filter" + (pending ? " busy" : "")}>
      <span>Showing</span>
      <select
        value={value}
        onChange={(e) => start(() => router.push(`/attendance?month=${month}&user=${e.target.value}`, { scroll: false }))}
      >
        <option value="all">Everyone</option>
        {meId != null ? <option value={meId}>You</option> : null}
        {teams.map((t) => (
          <optgroup key={t || "none"} label={t || "No team"}>
            {people.filter((p) => (p.team ?? "") === t && p.id !== meId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
