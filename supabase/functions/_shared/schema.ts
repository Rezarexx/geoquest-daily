import { sql } from "npm:drizzle-orm@0.45.2";
import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "npm:drizzle-orm@0.45.2/pg-core";

// One row per finished game, keyed by the visitor's browser id so records
// are never shared between visitors.
export const results = pgTable(
  "results",
  {
    id: serial("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    mode: text("mode", {
      enum: [
        "daily",
        "flag",
        "capital",
        "outline",
        "higherlower",
        "timeattack",
        "challenge",
        "mappin",
        "borderchain",
        "currency",
        "language",
        "trio",
      ],
    }).notNull(),
    // UTC date key YYYY-MM-DD the game belongs to.
    dateKey: text("date_key").notNull(),
    score: integer("score").notNull(),
    total: integer("total").notNull(),
    // Daily: the mystery country name. Other modes: short summary.
    detail: text("detail").notNull().default(""),
    // Client-generated idempotency key: retrying a save after a lost
    // response must not create a second result.
    clientEventId: text("client_event_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("results_visitor_idx").on(t.visitorId, t.mode),
    index("results_visitor_date_idx").on(t.visitorId, t.dateKey),
    uniqueIndex("results_client_event_idx").on(t.clientEventId),
    uniqueIndex("results_daily_once_idx")
      .on(t.visitorId, t.mode, t.dateKey)
      .where(sql`mode IN ('daily', 'trio')`),
  ],
);

// Passport stamps: one row per country a visitor has answered correctly.
export const stamps = pgTable(
  "stamps",
  {
    id: serial("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    // ISO3 country code, e.g. IDN.
    code3: text("code3").notNull(),
    // Game mode that earned the stamp.
    source: text("source").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("stamps_visitor_code_idx").on(t.visitorId, t.code3)],
);

// Badge unlocks: one row per badge a visitor has earned. Badges are computed
// from the visitor's stats on the client; this table records when each one
// was first seen unlocked (null for badges backfilled from progress that
// predates badge tracking, so no unlock date is invented) and whether the
// unlock celebration has already been shown, so it never repeats.
export const badgeUnlocks = pgTable(
  "badge_unlocks",
  {
    id: serial("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    badgeId: text("badge_id").notNull(),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true }),
    celebrated: integer("celebrated").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("badge_unlocks_visitor_badge_idx").on(t.visitorId, t.badgeId)],
);

// Pinned favourite badges (max 3 per visitor, enforced in the action),
// shown on Home and Records in pin order.
export const badgePins = pgTable(
  "badge_pins",
  {
    id: serial("id").primaryKey(),
    visitorId: text("visitor_id").notNull(),
    badgeId: text("badge_id").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("badge_pins_visitor_badge_idx").on(t.visitorId, t.badgeId)],
);

// Registered players. Registration is deliberately simple: a unique username
// plus a password (display name optional, no email or phone). The password is
// only ever stored as a salted PBKDF2 hash. `dataVisitorId` is the visitor id
// whose results/stamps/badges belong to this account: registering claims the
// current guest progress, and logging in elsewhere can merge that browser's
// guest progress into it.
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    username: text("username").notNull(),
    usernameLower: text("username_lower").notNull(),
    displayName: text("display_name").notNull(),
    passwordHash: text("password_hash").notNull(),
    passwordSalt: text("password_salt").notNull(),
    dataVisitorId: text("data_visitor_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("users_username_lower_idx").on(t.usernameLower),
    uniqueIndex("users_data_visitor_idx").on(t.dataVisitorId),
  ],
);

// Login sessions. Only the SHA-256 hash of the session token is stored; the
// raw token is returned to the client once and kept in that browser.
export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: text("token_hash").notNull(),
    userId: integer("user_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("sessions_token_hash_idx").on(t.tokenHash),
    index("sessions_user_idx").on(t.userId),
  ],
);

// Anti-bot guard tokens: server-issued form tokens (enforce a minimum human
// fill time, single use) and human-check challenges (short maths question,
// answer stored only as a hash, expiring, single use). Only token hashes are
// stored, never the raw token.
export const authGuard = pgTable(
  "auth_guard",
  {
    id: serial("id").primaryKey(),
    kind: text("kind", { enum: ["form", "challenge"] }).notNull(),
    tokenHash: text("token_hash").notNull(),
    answerHash: text("answer_hash"),
    used: integer("used").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("auth_guard_token_hash_idx").on(t.tokenHash),
    index("auth_guard_kind_idx").on(t.kind, t.createdAt),
  ],
);

// Login/registration attempts for rate limiting. Keys are SHA-256 hashes of
// the username or visitor id, so no extra personal data is stored.
export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: serial("id").primaryKey(),
    scope: text("scope").notNull(),
    keyHash: text("key_hash").notNull(),
    success: integer("success").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_attempts_scope_key_idx").on(t.scope, t.keyHash, t.createdAt)],
);

// Challenge-a-Friend duels: the creator plays 5 seeded questions, shares the
// code, and a friend plays the identical 5 questions to compare scores.
export const challenges = pgTable(
  "challenges",
  {
    id: serial("id").primaryKey(),
    code: text("code").notNull(),
    seed: integer("seed").notNull(),
    creatorVisitorId: text("creator_visitor_id").notNull(),
    creatorName: text("creator_name").notNull(),
    creatorScore: integer("creator_score").notNull(),
    total: integer("total").notNull().default(5),
    opponentVisitorId: text("opponent_visitor_id"),
    opponentName: text("opponent_name"),
    opponentScore: integer("opponent_score"),
    clientEventId: text("client_event_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("challenges_code_idx").on(t.code),
    uniqueIndex("challenges_client_event_idx").on(t.clientEventId),
    index("challenges_creator_idx").on(t.creatorVisitorId),
    index("challenges_opponent_idx").on(t.opponentVisitorId),
  ],
);

// Public moderation reports about a registered player's username/display name.
// The reporter is stored only as a SHA-256 hash (account id or guest visitor
// id), never as a raw identifier, and reports are never shown publicly.
export const nameReports = pgTable(
  "name_reports",
  {
    id: serial("id").primaryKey(),
    reporterHash: text("reporter_hash").notNull(),
    targetUsernameLower: text("target_username_lower").notNull(),
    targetDisplayName: text("target_display_name").notNull(),
    reason: text("reason", {
      enum: ["offensive", "impersonation", "spam", "personal-information", "other"],
    }).notNull(),
    details: text("details").notNull().default(""),
    status: text("status", { enum: ["new", "reviewed", "dismissed"] })
      .notNull()
      .default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("name_reports_target_idx").on(t.targetUsernameLower, t.createdAt),
    index("name_reports_reporter_idx").on(t.reporterHash, t.createdAt),
  ],
);

// Contact-form messages for the site owner. No public email address is
// invented; messages are stored here for review. The sender is a hash, with
// the username kept only when a logged-in player sends the message. An
// optional reply contact is stored only if the sender chooses to provide it.
export const contactMessages = pgTable(
  "contact_messages",
  {
    id: serial("id").primaryKey(),
    senderHash: text("sender_hash").notNull(),
    usernameLower: text("username_lower"),
    category: text("category", {
      enum: ["general", "bug", "account", "privacy", "data-correction", "other"],
    }).notNull(),
    message: text("message").notNull(),
    replyTo: text("reply_to"),
    status: text("status", { enum: ["new", "reviewed", "closed"] })
      .notNull()
      .default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("contact_messages_sender_idx").on(t.senderHash, t.createdAt),
    index("contact_messages_username_idx").on(t.usernameLower, t.createdAt),
  ],
);
