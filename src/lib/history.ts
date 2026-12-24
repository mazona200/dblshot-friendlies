import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { EarlyLeave, LeaveRequest, PunchFix } from "@/db/schema";
import { isPending, LEAVE_TYPES, leaveTypeOf } from "./leave";

/** Everything someone can ask for, in one list: leave, late arrival, early leave and punch fixes. */
export const KINDS = {
  ...Object.fromEntries(Object.entries(LEAVE_TYPES).map(([k, v]) => [k, v.label])),
  late: "Late arrival",
  early: "Early leave",
  fix: "Punch fix",
} as Record<string, string>;
export const STATES = { waiting: "Waiting", approved: "Approved", declined: "Declined", cancelled: "Cancelled" } as const;
export type State = keyof typeof STATES;

type Base = { key: string; userId: number; kind: string; state: State; sentAt: Date };
export type Entry = Base & (
  | { of: "leave"; row: LeaveRequest }
  | { of: "early"; row: EarlyLeave }
  | { of: "fix"; row: PunchFix }
);

const stateOf = (s: string): State => (s === "pending" || isPending(s) ? "waiting" : s === "rejected" || s === "declined" ? "declined" : s === "cancelled" ? "cancelled" : "approved");

/** Newest first. Only call this for HR and admins: it includes private notes. */
export async function requestHistory(userId?: number): Promise<Entry[]> {
  const db = await getDb();
  const { leaveRequests: l, earlyLeaves: e, punchFixes: f } = schema;
  const [leave, early, fixes] = await Promise.all([
    db.select().from(l).where(userId ? eq(l.userId, userId) : undefined).orderBy(desc(l.createdAt)),
    db.select().from(e).where(userId ? eq(e.userId, userId) : undefined).orderBy(desc(e.createdAt)),
    db.select().from(f).where(userId ? eq(f.userId, userId) : undefined).orderBy(desc(f.createdAt)),
  ]);
  const base = (of: string, r: { id: number; userId: number; status: string; createdAt: Date }, kind: string): Base =>
    ({ key: `${of}-${r.id}`, userId: r.userId, kind, state: stateOf(r.status), sentAt: r.createdAt });
  return [
    ...leave.map((row): Entry => ({ ...base("leave", row, leaveTypeOf(row.type)), of: "leave", row })),
    ...early.map((row): Entry => ({ ...base("early", row, row.kind === "late" ? "late" : "early"), of: "early", row })),
    ...fixes.map((row): Entry => ({ ...base("fix", row, "fix"), of: "fix", row })),
  ].sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
}
