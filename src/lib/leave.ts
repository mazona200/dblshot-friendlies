export const LEAVE_TYPES = {
  annual: { label: "Annual", hint: "Planned time off. Comes out of your yearly balance." },
  casual: { label: "Casual", hint: "Short-notice day off. Also comes out of your annual balance." },
  sick: { label: "Sick", hint: "Log it even after the fact, so it's on record. Mention a doctor's note if you have one." },
  wfh: { label: "Work from home", hint: "You're working, just not at the office. Uses no balance. Still punch in and out." },
  unpaid: { label: "Unpaid", hint: "Time off that doesn't come out of your annual balance." },
  other: { label: "Other", hint: "Bereavement, exams, anything else. Tell your manager what it is in the note." },
} as const;

export type LeaveType = keyof typeof LEAVE_TYPES;
export const leaveTypeOf = (t: string): LeaveType => (t in LEAVE_TYPES ? (t as LeaveType) : "other");

export const STATUS_LABEL: Record<string, string> = {
  pending_manager: "With manager",
  pending_ceo: "With CEO",
  approved: "Approved",
  rejected: "Declined",
  cancelled: "Cancelled",
};
export const STATUS_CLASS: Record<string, string> = {
  pending_manager: "s-pending",
  pending_ceo: "s-pending",
  approved: "s-approved",
  rejected: "s-rejected",
  cancelled: "s-withdrawn",
};
export const isPending = (s: string) => s === "pending_manager" || s === "pending_ceo";
