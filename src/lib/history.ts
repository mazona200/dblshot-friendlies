import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { EarlyLeave, LeaveRequest, Letter, PunchFix } from "@/db/schema";
import { isPending, LEAVE_TYPES, leaveTypeOf } from "./leave";

/** Everything someone can ask for, in one list: leave, late arrival, early leave, punch fixes and letters. */
export const KINDS = {
  ...Object.fromEntries(Object.entries(LEAVE_TYPES).map(([k, v]) => [k, v.label])),
  late: "Late arrival",
  early: "Early leave",
  fix: "Punch fix",
  letter: "Letter",
} as Record<string, string>;
export const STATES = { waiting: "Waiting", approved: "Approved", declined: "Declined", cancelled: "Cancelled" } as const;
export type State = keyof typeof STATES;
export const STATE_CLASS: Record<State, string> = { waiting: "s-pending", approved: "s-approved", declined: "s-rejected", cancelled: "s-withdrawn" };

type Base = { key: string; userId: number; kind: string; state: State; sentAt: Date };
export type Entry = Base & (
  | { of: "leave"; row: LeaveRequest }
  | { of: "early"; row: EarlyLeave }
  | { of: "fix"; row: PunchFix }
  | { of: "letter"; row: Omit<Letter, "content"> }
);

const stateOf = (s: string): State => (s === "pending" || isPending(s) ? "waiting" : s === "rejected" || s === "declined" ? "declined" : s === "cancelled" ? "cancelled" : "approved");

/** Newest first. Only call this for HR and admins: it includes private notes. */
export async function requestHistory(userId?: number): Promise<Entry[]> {
  const db = await getDb();
  const { leaveRequests: l, earlyLeaves: e, punchFixes: f, letters: t } = schema;
  const [leave, early, fixes, letters] = await Promise.all([
    db.select().from(l).where(userId ? eq(l.userId, userId) : undefined).orderBy(desc(l.createdAt)),
    db.select().from(e).where(userId ? eq(e.userId, userId) : undefined).orderBy(desc(e.createdAt)),
    db.select().from(f).where(userId ? eq(f.userId, userId) : undefined).orderBy(desc(f.createdAt)),
    db.select({
      id: t.id, userId: t.userId, addressedTo: t.addressedTo, note: t.note, status: t.status, comment: t.comment,
      decidedBy: t.decidedBy, decidedAt: t.decidedAt, createdAt: t.createdAt,
    }).from(t).where(userId ? eq(t.userId, userId) : undefined).orderBy(desc(t.createdAt)),
  ]);
  const base = (of: string, r: { id: number; userId: number; status: string; createdAt: Date }, kind: string): Base =>
    ({ key: `${of}-${r.id}`, userId: r.userId, kind, state: stateOf(r.status), sentAt: r.createdAt });
  return [
    ...leave.map((row): Entry => ({ ...base("leave", row, leaveTypeOf(row.type)), of: "leave", row })),
    ...early.map((row): Entry => ({ ...base("early", row, row.kind === "late" ? "late" : "early"), of: "early", row })),
    ...fixes.map((row): Entry => ({ ...base("fix", row, "fix"), of: "fix", row })),
    ...letters.map((row): Entry => ({ ...base("letter", row, "letter"), of: "letter", row })),
  ].sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime());
}
