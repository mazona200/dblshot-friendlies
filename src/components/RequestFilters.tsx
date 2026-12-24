"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

type Opt = { value: string; label: string };
type Filter = { name: string; label: string; value: string; options: Opt[] };

/** Employee, type, status and month. Picking one reloads the list with the others kept. */
export function RequestFilters({ filters }: { filters: Filter[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const go = (name: string, value: string) => {
    const q = new URLSearchParams();
    for (const f of filters) {
      const v = f.name === name ? value : f.value;
      if (v) q.set(f.name, v);
    }
    start(() => router.push(`/requests${q.size ? `?${q}` : ""}`, { scroll: false }));
  };
  return (
    <div className={"req-filters" + (pending ? " busy" : "")} role="group" aria-label="Filter requests">
      {filters.map((f) => (
        <label key={f.name} className="field">
          <span>{f.label}</span>
          <select value={f.value} onChange={(e) => go(f.name, e.target.value)}>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
}
