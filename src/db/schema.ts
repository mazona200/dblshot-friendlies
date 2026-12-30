import { sql } from "drizzle-orm";
import {
  uniqueIndex,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  /** work email, always @dblshot.co */
  email: text("email").unique(),
  name: text("name").notNull(),
  title: text("title"),
  passwordHash: text("password_hash").notNull(),
  managerId: integer("manager_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  /** Secret in the person's private calendar link (/cal/<token>.ics). Null until they set it up; resetting changes it. */
  calendarToken: text("calendar_token").unique(),
  /** First day at Dblshot. Drives the yearly allowance: a share of the first-year days, then the full days after one year. */
  startDate: date("start_date", { mode: "string" }),
  /** Birthday (any year; only month and day are used). Shown to the team on the day. */
  birthday: date("birthday", { mode: "string" }),
  /** Mobile number for the team directory (call / WhatsApp). Optional; the person adds it themselves. */
  phone: text("phone"),
  /** Bumped each time the profile photo changes (0 = no photo). Keeps photo URLs cache-friendly. */
  avatarVersion: integer("avatar_version").notNull().default(0),
  /** Team name, e.g. "Software" or "Performance Marketing". */
  team: text("team"),
  /** Other teams this person also belongs to (e.g. someone who works across Creative and Performance). */
  extraTeams: text("extra_teams").array().notNull().default([]),
  /** Someone who gets an FYI notice whenever this person sends a request (they can't approve it). */
  ccId: integer("cc_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  isAdmin: boolean("is_admin").notNull().default(false),
  isCeo: boolean("is_ceo").notNull().default(false),
  isHr: boolean("is_hr").notNull().default(false),
  /** Company owner: sees everything, never punches in. */
  isOwner: boolean("is_owner").notNull().default(false),
  /** Doesn't punch in and has no attendance (e.g. freelancers). */
  noAttendance: boolean("no_attendance").notNull().default(false),
  /** Their own week: per weekday "office"/"home"/"off", full or half day. Empty = the normal week. */
  schedule: jsonb("schedule").$type<Record<string, { mode: "office" | "home" | "off"; half: boolean }>>().notNull().default({}),
  /** Intern/trainee: under Egypt's Labour Law 14/2025 annual leave only starts after 6 months of service. */
  isIntern: boolean("is_intern").notNull().default(false),
  annualDays: real("annual_days"),
  active: boolean("active").notNull().default(true),
  /** false while a self-made account waits for an admin to approve it */
  approved: boolean("approved").notNull().default(true),
  /** Personal look and home layout (see src/lib/prefs.ts). */
  prefs: jsonb("prefs").$type<Record<string, unknown>>().notNull().default({}),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  failedLogins: integer("failed_logins").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(), // sha256 of the cookie token
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/**
 * status flow:
 *   pending_manager -> pending_ceo -> approved
 *   any pending     -> rejected | cancelled
 */
export const leaveRequests = pgTable(
  "leave_requests",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    endDate: date("end_date", { mode: "string" }).notNull(),
    half: boolean("half").notNull().default(false),
    days: real("days").notNull(),
    note: text("note"),
    status: text("status").notNull(),
    managerId: integer("manager_id").references(() => users.id, { onDelete: "set null" }),
    managerAction: text("manager_action"),
    managerComment: text("manager_comment"),
    managerAt: timestamp("manager_at", { withTimezone: true }),
    ceoId: integer("ceo_id").references(() => users.id, { onDelete: "set null" }),
    ceoAction: text("ceo_action"),
    ceoComment: text("ceo_comment"),
    ceoAt: timestamp("ceo_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [index("leave_user_idx").on(t.userId), index("leave_status_idx").on(t.status)],
);

export const punches = pgTable(
  "punches",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    workDate: date("work_date", { mode: "string" }).notNull(),
    inAt: timestamp("in_at", { withTimezone: true }).notNull(),
    inPlace: text("in_place").notNull().default("unknown"),
    inLat: real("in_lat"),
    inLng: real("in_lng"),
    outAt: timestamp("out_at", { withTimezone: true }),
    outPlace: text("out_place"),
    outLat: real("out_lat"),
    outLng: real("out_lng"),
  },
  (t) => [index("punch_user_date_idx").on(t.userId, t.workDate)],
);

export type Holiday = { date: string; name: string };

export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  annualDays: real("annual_days").notNull().default(21),
  /** Annual days in someone's first year (shared by months worked); annualDays applies from their 1-year anniversary. */
  firstYearDays: real("first_year_days").notNull().default(15),
  casualCap: real("casual_cap").notNull().default(6),
  weekend: jsonb("weekend").$type<number[]>().notNull().default([5, 6]),
  holidays: jsonb("holidays").$type<Holiday[]>().notNull().default([]),
  workStart: text("work_start").notNull().default("10:00"),
  graceMinutes: integer("grace_minutes").notNull().default(15),
  /** A normal working day; time worked beyond it counts as overtime. */
  dayHours: real("day_hours").notNull().default(8),
  officeLat: real("office_lat"),
  officeLng: real("office_lng"),
  officeRadiusM: integer("office_radius_m").notNull().default(200),
  /** Opens the office QR screen without logging in (/kiosk?k=...). */
  kioskKey: text("kiosk_key"),
  /** Signs the rotating QR codes. */
  kioskSecret: text("kiosk_secret"),
  /** When on, the app's punch button only works on approved work-from-home days; otherwise scan the office QR. */
  requireQr: boolean("require_qr").notNull().default(false),
  /** When on, punching (button or QR) only works within officeRadiusM of the office, unless working from home. */
  enforceLocation: boolean("enforce_location").notNull().default(false),
  /** Printed poster QR (/scan?f=...). Never changes unless an admin replaces it. */
  fixedQrCode: text("fixed_qr_code"),
  /** Minutes of early leave each person may take per month without it counting as short time. */
  earlyLeaveMinutes: integer("early_leave_minutes").notNull().default(120),
  /** Public internet addresses of the office network. A punch from one counts as at the office when the phone can't give a location. */
  officeIps: text("office_ips").array().notNull().default([]),
  /** Kinds of notification an admin turned off for everyone (keys of COMPANY_ALERTS). */
  alertsOff: text("alerts_off").array().notNull().default([]),
  /** Printed on HR letters. Name falls back to "Dblshot" until HR fills in the registered one. */
  companyName: text("company_name"),
  companyAddress: text("company_address"),
  companyContact: text("company_contact"),
});

export type User = typeof users.$inferSelect;
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type Punch = typeof punches.$inferSelect;
export type Settings = typeof settings.$inferSelect;

export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body"),
    href: text("href"),
    tone: text("tone").notNull().default("info"), // info | good | bad | action
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notif_user_idx").on(t.userId, t.createdAt)],
);

/** An employee asking HR to fix a missed or wrong punch. Times are "HH:MM" Cairo time. */
export const punchFixes = pgTable(
  "punch_fixes",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    workDate: date("work_date", { mode: "string" }).notNull(),
    punchId: integer("punch_id").references(() => punches.id, { onDelete: "set null" }),
    inTime: text("in_time"),
    outTime: text("out_time"),
    reason: text("reason").notNull(),
    status: text("status").notNull().default("pending"), // pending | approved | rejected
    decidedBy: integer("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    comment: text("comment"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("fix_status_idx").on(t.status), index("fix_user_idx").on(t.userId)],
);

/**
 * A correction to one person's annual allowance for one year (e.g. an opening balance carried in from
 * before the app: days = days left minus the default allowance). Unused days then carry forward automatically.
 */
export const leaveAdjustments = pgTable(
  "leave_adjustments",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    days: real("days").notNull(),
    /** "delta": add days to that year's allowance. "opening": that year's total is exactly `days` (a balance brought in from before the app). */
    kind: text("kind").notNull().default("delta"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("leave_adj_user_year").on(t.userId, t.year)],
);

/** Profile photos, kept apart from users so normal queries stay light. Small square WebP/JPEG, base64. */
export const userAvatars = pgTable("user_avatars", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: text("data").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A supporting document on a request (e.g. a sick note). Private: the employee, HR, CEO and admins only. */
export const requestDocuments = pgTable(
  "request_documents",
  {
    id: serial("id").primaryKey(),
    requestId: integer("request_id").notNull().references(() => leaveRequests.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    mime: text("mime").notNull(),
    size: integer("size").notNull(),
    data: text("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("request_documents_request").on(t.requestId)],
);

/** Company-wide news posted by HR, the CEO or admins. Everyone can read them. */
export const announcements = pgTable(
  "announcements",
  {
    id: serial("id").primaryKey(),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    pinned: boolean("pinned").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("announcements_created_idx").on(t.createdAt)],
);
export type Announcement = typeof announcements.$inferSelect;

export type Notification = typeof notifications.$inferSelect;
export type PunchFix = typeof punchFixes.$inferSelect;

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    device: text("device"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("push_user_idx").on(t.userId)],
);

/** Office Hunt: things hidden around the office with a QR sticker on them. */
export const huntItems = pgTable("hunt_items", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  clue: text("clue").notNull(),
  points: integer("points").notNull().default(10),
  /** What the sticker's QR contains; changes each round so old photos stop working. */
  code: text("code").notNull().unique(),
  round: integer("round").notNull().default(1),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const huntFinds = pgTable(
  "hunt_finds",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    itemId: integer("item_id").notNull().references(() => huntItems.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    points: integer("points").notNull(),
    foundAt: timestamp("found_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("hunt_find_once").on(t.userId, t.itemId, t.round)],
);

export const gameScores = pgTable(
  "game_scores",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    game: text("game").notNull(),
    score: integer("score").notNull(),
    points: integer("points").notNull(),
    playedOn: date("played_on", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("game_user_day_idx").on(t.userId, t.playedOn)],
);

export type HuntItem = typeof huntItems.$inferSelect;

/** One row per scheduled alert already sent (e.g. "prayer:2027-01-07:Dhuhr"), so a re-run never sends twice. */
export const sentAlerts = pgTable("sent_alerts", {
  key: text("key").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Thanks from one teammate to another, shown on the kudos wall. */
export const kudos = pgTable(
  "kudos",
  {
    id: serial("id").primaryKey(),
    fromId: integer("from_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    toId: integer("to_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull().default("🙌"),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("kudos_created_idx").on(t.createdAt), index("kudos_to_idx").on(t.toId)],
);
export type Kudo = typeof kudos.$inferSelect;

/** Quick team votes (lunch, outing date...). One vote per person, changeable until it closes. */
export const polls = pgTable(
  "polls",
  {
    id: serial("id").primaryKey(),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    question: text("question").notNull(),
    options: jsonb("options").$type<string[]>().notNull(),
    closesOn: date("closes_on", { mode: "string" }),
    closed: boolean("closed").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("polls_created_idx").on(t.createdAt)],
);
export type Poll = typeof polls.$inferSelect;

export const pollVotes = pgTable(
  "poll_votes",
  {
    pollId: integer("poll_id").notNull().references(() => polls.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    option: integer("option").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("poll_votes_once").on(t.pollId, t.userId)],
);

/** Early leave and late arrivals taken from the monthly allowance (settings.earlyLeaveMinutes). */
export const earlyLeaves = pgTable(
  "early_leaves",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    workDate: date("work_date", { mode: "string" }).notNull(),
    minutes: integer("minutes").notNull(),
    note: text("note"),
    /** "early" (leave before the end of the day) or "late" (arrive after the start). Both share one monthly allowance. */
    kind: text("kind").notNull().default("early"),
    /** "pending" (waiting for the CEO), "approved", "declined" or "cancelled". Rows from before approvals existed are approved. */
    status: text("status").notNull().default("approved"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // One live request per day and kind; declined and cancelled ones stay as history.
  (t) => [uniqueIndex("early_leaves_live").on(t.userId, t.workDate, t.kind).where(sql`status in ('pending', 'approved')`), index("early_leaves_user_day").on(t.userId, t.workDate)],
);
export type EarlyLeave = typeof earlyLeaves.$inferSelect;

/**
 * Calendar reminders. Personal ones only their owner sees; admins, HR and the CEO can share one
 * with everyone (a meeting, an outing). A push goes out at the time (9:00 for all-day ones),
 * and they appear in the person's Apple / Google / Outlook calendar feed with an alarm.
 */
export const reminders = pgTable(
  "reminders",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    note: text("note"),
    date: date("date").notNull(),
    time: text("time"), // "HH:MM" Cairo, or null for all day
    everyone: boolean("everyone").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("reminders_date_idx").on(t.date), index("reminders_user_idx").on(t.userId)],
);
export type Reminder = typeof reminders.$inferSelect;

/** How someone feels at the start of the day: 1 😴, 2 😐, 3 🙂, 4 🔥. HR sees each person's; the team sees only the average. */
export const moods = pgTable(
  "moods",
  {
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    workDate: date("work_date", { mode: "string" }).notNull(),
    mood: integer("mood").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("moods_user_day").on(t.userId, t.workDate), index("moods_day_idx").on(t.workDate)],
);

/** Funny things said in the office. The most-voted recent one is the quote of the day. */
export const quotes = pgTable(
  "quotes",
  {
    id: serial("id").primaryKey(),
    authorId: integer("author_id").references(() => users.id, { onDelete: "set null" }),
    saidById: integer("said_by_id").references(() => users.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("quotes_created_idx").on(t.createdAt)],
);
export type Quote = typeof quotes.$inferSelect;

export const quoteVotes = pgTable(
  "quote_votes",
  {
    quoteId: integer("quote_id").notNull().references(() => quotes.id, { onDelete: "cascade" }),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("quote_votes_once").on(t.quoteId, t.userId)],
);

/** Birthday wishes: one per teammate per birthday year, shown on the birthday person's wall. */
export const wishes = pgTable(
  "wishes",
  {
    id: serial("id").primaryKey(),
    toId: integer("to_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    fromId: integer("from_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    emoji: text("emoji").notNull().default("🎂"),
    message: text("message").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("wishes_once").on(t.toId, t.fromId, t.year)],
);
export type Wish = typeof wishes.$inferSelect;

/** Not used since awards were removed (Dec 2026); kept so past ones aren't dropped. Monthly awards, decided on the 21st for the period that ended on the 20th (kind: early-bird, kudos, improved, night-owl). */
export const awards = pgTable(
  "awards",
  {
    id: serial("id").primaryKey(),
    month: text("month").notNull(), // YYYY-MM
    kind: text("kind").notNull(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    detail: text("detail").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("awards_month_kind").on(t.month, t.kind), index("awards_user_idx").on(t.userId)],
);
export type Award = typeof awards.$inferSelect;

/** What an approved letter says, fixed at approval so a later profile change never rewrites it. */
export type LetterContent = {
  name: string;
  title: string;
  startDate: string;
  intern: boolean;
  company: string;
  address: string;
  contact: string;
  approvedBy: string;
  /** YYYY-MM-DD, Cairo */
  issuedOn: string;
};

/** Not used since the HR desk was removed (Dec 2026), like handbookTopics, equipment and documentDates below. Kept so no data is dropped.
 * Employment letters: asked for by the employee, approved by HR, downloaded as a PDF. */
export const letters = pgTable(
  "letters",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Who the letter is for, e.g. a bank. Empty = "To whom it may concern". */
    addressedTo: text("addressed_to"),
    /** A note for HR only; never printed. */
    note: text("note"),
    status: text("status").notNull().default("pending"), // pending | approved | rejected | cancelled
    comment: text("comment"),
    decidedBy: integer("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    content: jsonb("content").$type<LetterContent>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("letters_user_idx").on(t.userId), index("letters_status_idx").on(t.status)],
);
export type Letter = typeof letters.$inferSelect;

/** Extra handbook topics written by HR. The leave rules and hours come from the settings instead. */
export const handbookTopics = pgTable("handbook_topics", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export type HandbookTopic = typeof handbookTopics.$inferSelect;

/** Company equipment and who has it. */
export const equipment = pgTable(
  "equipment",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    serial: text("serial"),
    note: text("note"),
    holderId: integer("holder_id").references(() => users.id, { onDelete: "set null" }),
    /** Kept next to holderId, so we still know who has it if their account is deleted. Null = in storage. */
    holderName: text("holder_name"),
    givenOn: date("given_on", { mode: "string" }),
    /** Has to come back when the person leaves. */
    mustReturn: boolean("must_return").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("equipment_holder_idx").on(t.holderId)],
);
export type Equipment = typeof equipment.$inferSelect;

/** Dates HR has to act on before they pass: contracts, probation, IDs. Only the date is kept, never a copy of the document. */
export const documentDates = pgTable(
  "document_dates",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    endsOn: date("ends_on", { mode: "string" }).notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("document_dates_ends_idx").on(t.endsOn)],
);
export type DocumentDate = typeof documentDates.$inferSelect;

/**
 * Meeting room bookings, in minutes since midnight Cairo time. The migration also adds a rule
 * (room_no_overlap) that makes the database itself refuse two bookings at the same time.
 */
export const roomBookings = pgTable(
  "room_bookings",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
    title: text("title"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("room_bookings_date_idx").on(t.date)],
);
export type RoomBooking = typeof roomBookings.$inferSelect;
