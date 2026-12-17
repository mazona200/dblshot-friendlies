/** Every team someone belongs to: their main team first, then any others. */
export function teamsOf(p: { team: string | null; extraTeams?: string[] | null }): string[] {
  return [...new Set([p.team, ...(p.extraTeams ?? [])].filter((t): t is string => !!t && !!t.trim()))];
}

/** All team names in use, sorted. */
export function allTeams(people: { team: string | null; extraTeams?: string[] | null }[]): string[] {
  return [...new Set(people.flatMap(teamsOf))].sort((a, b) => a.localeCompare(b));
}

/** "Creative, Performance" from a comma-separated input, cleaned. */
export function parseTeams(raw: string): string[] {
  return [...new Set(raw.split(",").map((t) => t.replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean))].slice(0, 10);
}
