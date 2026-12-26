import { getCurrentUser, seesEveryone, tracksAttendance } from "@/lib/auth";
import { DAILY_COLUMNS, dailyCells, dailyFor } from "@/lib/dailyReport";
import { PAYROLL_COLUMNS, payrollFor } from "@/lib/payroll";
import { cairoDate, fmtDuration, isMonth, periodBounds, periodOf } from "@/lib/time";

const cell = (v: string | number) => {
  const s = String(v);
  // neutralise spreadsheet formulas and quote when needed
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u || u.mustChangePassword || !(seesEveryone(u) || tracksAttendance(u))) return new Response("Not allowed", { status: 403 });
  const q = new URL(req.url).searchParams;
  const m = q.get("month");
  const month = isMonth(m) ? m : periodOf(cairoDate());
  const onlyId = seesEveryone(u) ? undefined : u.id; // employees download only their own rows
  const summary = q.get("type") === "summary";
  const table = summary
    ? [
        ["Employee", "Username", "Team", ...PAYROLL_COLUMNS.map((c) => c.label)],
        ...(await payrollFor(month, onlyId)).map((r) => [r.name, r.username, r.team ?? "", ...PAYROLL_COLUMNS.map((c) => (c.fmt === "dur" ? fmtDuration(r[c.key] as number) : (r[c.key] as number)))]),
      ]
    : [DAILY_COLUMNS, ...(await dailyFor(month, onlyId)).map(dailyCells)];
  const lines = table.map((r) => r.map(cell).join(","));
  return new Response("﻿" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leek-wa-el-3aleek-${summary ? "totals" : "daily"}-${periodBounds(month).from}-to-${periodBounds(month).to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
