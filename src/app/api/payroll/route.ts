import { getCurrentUser, seesEveryone, tracksAttendance } from "@/lib/auth";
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
  const m = new URL(req.url).searchParams.get("month");
  const month = isMonth(m) ? m : periodOf(cairoDate());
  const rows = await payrollFor(month, seesEveryone(u) ? undefined : u.id); // employees download only their own row
  const lines = [
    ["Employee", "Username", "Team", ...PAYROLL_COLUMNS.map((c) => c.label)].map(cell).join(","),
    ...rows.map((r) => [r.name, r.username, r.team ?? "", ...PAYROLL_COLUMNS.map((c) => (c.fmt === "dur" ? fmtDuration(r[c.key] as number) : (r[c.key] as number)))].map(cell).join(",")),
  ];
  return new Response("﻿" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leek-wa-el-3aleek-${periodBounds(month).from}-to-${periodBounds(month).to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
