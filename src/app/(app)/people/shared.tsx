import { allTeams } from "@/lib/teams";
import type { User } from "@/db/schema";

export function ManagerSelect({ people, value, self }: { people: User[]; value: number | null; self?: number }) {
  return (
    <select name="managerId" defaultValue={value ?? ""}>
      <option value="">No manager (goes straight to the CEO)</option>
      {people.filter((p) => p.id !== self).map((p) => <option key={p.id} value={p.id}>{p.name}{p.isCeo ? " (CEO)" : ""}</option>)}
    </select>
  );
}

export function CcSelect({ people, value, self }: { people: User[]; value: number | null; self?: number }) {
  return (
    <select name="ccId" defaultValue={value ?? ""}>
      <option value="">Nobody</option>
      {people.filter((p) => p.id !== self).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );
}

/** "Abdelrahman → CEO · FYI Ali" */
export function routeText(p: User, byId: Map<number, User>) {
  if (p.isCeo) return "Approves own requests";
  const steps = [p.managerId ? byId.get(p.managerId)?.name.split(" ")[0] ?? "?" : null, "CEO"].filter(Boolean).join(" → ");
  const cc = p.ccId ? ` · FYI ${byId.get(p.ccId)?.name.split(" ")[0] ?? "?"}` : "";
  return `${steps}${cc}`;
}

export function TeamsList({ people }: { people: User[] }) {
  return <datalist id="teams">{allTeams(people).map((t) => <option key={t} value={t} />)}</datalist>;
}
