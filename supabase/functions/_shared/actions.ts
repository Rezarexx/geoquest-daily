import { defineAction, z, type ActionsModule, type Ctx } from "./sdk.ts";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql } from "npm:drizzle-orm@0.45.2";
import * as schema from "./schema.ts";

const modeEnum = z.enum([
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
]);
const visitorId = z.string().min(8).max(64);
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const stampCodes = z.array(z.string().regex(/^[A-Z]{3}$/)).max(80).default([]);
const clientEventId = z.string().min(8).max(80).optional();
const VALID_STAMP_CODES = new Set(
  "AFG ALB DZA AND AGO ATG ARG ARM AUS AUT AZE BHS BHR BGD BRB BLR BEL BLZ BEN BTN BOL BIH BWA BRA BRN BGR BFA BDI KHM CMR CAN CPV CAF TCD CHL CHN COL COM COG CRI HRV CUB CYP CZE COD DNK DJI DMA DOM ECU EGY SLV GNQ ERI EST SWZ ETH FJI FIN FRA GAB GMB GEO DEU GHA GRC GRD GTM GIN GNB GUY HTI HND HUN ISL IND IDN IRN IRQ IRL ISR ITA CIV JAM JPN JOR KAZ KEN KIR KWT KGZ LAO LVA LBN LSO LBR LBY LIE LTU LUX MDG MWI MYS MDV MLI MLT MHL MRT MUS MEX FSM MDA MCO MNG MNE MAR MOZ MMR NAM NRU NPL NLD NZL NIC NER NGA PRK MKD NOR OMN PAK PLW PAN PNG PRY PER PHL POL PRT QAT ROU RUS RWA KNA LCA VCT WSM SMR SAU SEN SRB SYC SLE SGP SVK SVN SLB SOM ZAF KOR SSD ESP LKA SDN SUR SWE CHE SYR STP TJK TZA THA TLS TGO TON TTO TUN TKM TUV TUR UGA UKR ARE GBR USA URY UZB VUT VEN VNM YEM ZMB ZWE".split(
    " ",
  ),
);
// Every badge id the client catalog can compute (client/src/lib/passport.ts).
// Unlock/pin requests naming anything else are rejected.
const VALID_BADGE_IDS = new Set(
  "daily-detective daily-sleuth daily-mastermind one-clue-wonder clue-whisperer mind-reader daily-regular daily-devotee daily-legend warming-up 7-day-explorer fortnight-flame month-of-quests flag-finder flag-master flag-perfect capital-scout capital-hunter capital-perfect outline-spotter outline-ace outline-perfect coin-collector money-matters mint-condition language-learner polyglot native-speaker quiz-all-rounder good-instincts streak-survivor unstoppable quick-thinker speedster lightning-brain on-the-map pinpoint human-gps border-hopper border-runner continental-crosser across-the-continent challenger duelist duel-champion duel-legend perfect-duel trio-star trio-pro trio-legend trio-regular first-stamp stamp-collector frequent-flyer globe-trotter passport-pro world-collector two-continents four-corners region-ranger region-complete first-quest seasoned-explorer geoquest-veteran living-atlas mode-explorer mode-hopper master-of-all-modes knowledge-bank walking-encyclopedia geography-legend".split(
    " ",
  ),
);
const badgeIds = z.array(z.string().min(1).max(48)).max(200);
const playerName = z.string().trim().min(1).max(24);
const challengeCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{6}$/, "Enter the 6-character challenge code.");

const resultShape = z.object({
  mode: modeEnum,
  dateKey: z.string(),
  score: z.number(),
  total: z.number(),
  detail: z.string(),
  createdAt: z.string(),
});

const challengeShape = z.object({
  found: z.boolean(),
  message: z.string(),
  code: z.string(),
  seed: z.number(),
  total: z.number(),
  creatorName: z.string(),
  creatorScore: z.number(),
  opponentName: z.string().nullable(),
  opponentScore: z.number().nullable(),
  status: z.enum(["open", "completed", "missing"]),
  role: z.enum(["creator", "opponent", "spectator"]),
});

type ChallengeRow = typeof schema.challenges.$inferSelect;

function challengeView(row: ChallengeRow | undefined, vid: string, code: string) {
  if (!row) {
    return {
      found: false,
      message: "No challenge with that code. Check the code and try again.",
      code,
      seed: 0,
      total: 5,
      creatorName: "",
      creatorScore: 0,
      opponentName: null,
      opponentScore: null,
      status: "missing" as const,
      role: "spectator" as const,
    };
  }
  const role =
    row.creatorVisitorId === vid
      ? ("creator" as const)
      : row.opponentVisitorId === vid
        ? ("opponent" as const)
        : ("spectator" as const);
  return {
    found: true,
    message: "",
    code: row.code,
    seed: row.seed,
    total: row.total,
    creatorName: row.creatorName,
    creatorScore: row.creatorScore,
    opponentName: row.opponentName,
    opponentScore: row.opponentScore,
    status: row.opponentScore === null ? ("open" as const) : ("completed" as const),
    role,
  };
}

/** Insert passport stamps the visitor does not own yet; returns the new codes. */
async function addStamps(
  ctx: Ctx,
  vid: string,
  codes: string[],
  source: string,
): Promise<string[]> {
  const unique = [...new Set(codes)].filter((code) => VALID_STAMP_CODES.has(code));
  if (unique.length === 0) return [];
  const db = ctx.db<typeof schema>();
  const fresh: string[] = [];
  for (const code3 of unique) {
    const inserted = await db
      .insert(schema.stamps)
      .values({ visitorId: vid, code3, source })
      .onConflictDoNothing({
        target: [schema.stamps.visitorId, schema.stamps.code3],
      })
      .returning({ code3: schema.stamps.code3 });
    if (inserted[0]) fresh.push(inserted[0].code3);
  }
  return fresh;
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ------------------------------------------------------------------ */
/* Accounts: simple username + password registration, guest claiming, */
/* sessions, guest-progress merge, and the registered leaderboard.    */
/* Passwords are salted PBKDF2 hashes; session tokens are stored only */
/* as SHA-256 hashes. Neither is ever returned to a client.           */
/* ------------------------------------------------------------------ */

const usernameField = z
  .string()
  .trim()
  .min(3, "Username must be 3–20 characters: letters, numbers or underscores.")
  .max(20, "Username must be 3–20 characters: letters, numbers or underscores.")
  .regex(
    /^[A-Za-z0-9_]{3,20}$/,
    "Username must be 3–20 characters: letters, numbers or underscores.",
  );
const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be at most 72 characters.");
const sessionToken = z.string().min(20).max(128);
const displayNameField = z
  .string()
  .trim()
  .min(1, "Display name must be 1–24 characters.")
  .max(24, "Display name must be 1–24 characters.");

// Public-name rules: usernames/display names appear on the leaderboard, so
// reserved staff-like names, links, contact details and a small set of severe
// slurs/profanity are rejected at registration and when a name is changed.
// Players can also report a name from the leaderboard for review.
const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "geoquest",
  "geoquestdaily",
  "guest",
  "help",
  "moderator",
  "mod",
  "null",
  "official",
  "root",
  "staff",
  "support",
  "system",
  "undefined",
]);
const BLOCKED_NAME_PARTS = [
  "fuck",
  "shit",
  "bitch",
  "nigger",
  "nigga",
  "faggot",
  "retard",
  "porn",
  "hitler",
  "nazi",
];

function publicNameError(value: string, label: "Username" | "Display name"): string | null {
  const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (label === "Username" && RESERVED_USERNAMES.has(normalized)) {
    return "That username is reserved — please choose another one.";
  }
  if (BLOCKED_NAME_PARTS.some((part) => normalized.includes(part))) {
    return `${label} contains language that is not allowed on the public leaderboard.`;
  }
  if (label === "Display name") {
    if (/[\u0000-\u001f\u007f]/.test(value)) {
      return "Display name contains characters that are not allowed.";
    }
    if (/(https?:\/\/|www\.|\.com\b|\.net\b|\.org\b|@)/i.test(value)) {
      return "Display name cannot contain a link, email address or @handle.";
    }
    if (/(?:\+?\d[\s-]?){7,}/.test(value)) {
      return "Display name cannot contain a phone number.";
    }
  }
  return null;
}

async function verifyPassword(user: UserRow, password: string): Promise<boolean> {
  const candidate = await hashPassword(password, base64ToBytes(user.passwordSalt));
  return timingSafeEqual(candidate, user.passwordHash);
}

async function requireSessionUser(ctx: Ctx, token: string): Promise<UserRow> {
  const user = await sessionUser(ctx, token);
  if (!user) throw new Error("Your session expired — log in again.");
  return user;
}

const accountShape = z.object({
  username: z.string(),
  displayName: z.string(),
  // The owner's own data id, returned only to that account's session so the
  // client can load its records. Never exposed on the leaderboard.
  dataVisitorId: z.string(),
  createdAt: z.string(),
});

type UserRow = typeof schema.users.$inferSelect;

function accountView(user: UserRow) {
  return {
    username: user.username,
    displayName: user.displayName,
    dataVisitorId: user.dataVisitorId,
    createdAt: user.createdAt.toISOString(),
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hashPassword(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: 120000, hash: "SHA-256" },
    key,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function createSession(ctx: Ctx, userId: number): Promise<string> {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  const token = bytesToBase64(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const db = ctx.db<typeof schema>();
  await db.insert(schema.sessions).values({
    tokenHash: await sha256Hex(token),
    userId,
    expiresAt: new Date(Date.now() + 90 * 86400000),
  });
  return token;
}

async function sessionUser(ctx: Ctx, token: string): Promise<UserRow | null> {
  const db = ctx.db<typeof schema>();
  const tokenHash = await sha256Hex(token);
  const rows = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.tokenHash, tokenHash))
    .limit(1);
  const session = rows[0];
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, session.id));
    return null;
  }
  const users = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, session.userId))
    .limit(1);
  return users[0] ?? null;
}


/* ------------------------------------------------------------------ */
/* Anti-bot layers (no external CAPTCHA): honeypot field, server-     */
/* issued single-use form tokens enforcing a minimum fill time,      */
/* rate limits with progressive delay, and a short server-generated  */
/* human-check question after repeated suspicious attempts. Normal   */
/* first attempts never see a challenge. This raises the cost of     */
/* automation; it does not claim to stop every bot.                   */
/* ------------------------------------------------------------------ */

const FORM_MIN_FILL_MS = 1200;
const FORM_TOKEN_TTL_MS = 30 * 60000;
const CHALLENGE_TTL_MS = 5 * 60000;
const LOGIN_CHALLENGE_AFTER = 3; // failed logins in 15 min
const REGISTER_CHALLENGE_AFTER = 2; // register attempts in 1 hour per browser
const REGISTER_MAX_PER_HOUR = 3;

function randomToken(): string {
  const raw = new Uint8Array(32);
  crypto.getRandomValues(raw);
  return bytesToBase64(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function issueGuardToken(
  ctx: Ctx,
  kind: "form" | "challenge",
  answer: string | null,
  ttlMs: number,
): Promise<string> {
  const token = randomToken();
  const db = ctx.db<typeof schema>();
  // Opportunistic cleanup of expired guard rows.
  await db.delete(schema.authGuard).where(lt(schema.authGuard.expiresAt, new Date()));
  await db.insert(schema.authGuard).values({
    kind,
    tokenHash: await sha256Hex(token),
    answerHash: answer === null ? null : await sha256Hex(`${token}:${answer}`),
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

async function consumeGuardToken(
  ctx: Ctx,
  kind: "form" | "challenge",
  token: string,
): Promise<{ createdAt: Date; answerHash: string | null } | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.authGuard)
    .where(
      and(
        eq(schema.authGuard.tokenHash, await sha256Hex(token)),
        eq(schema.authGuard.kind, kind),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row || row.used !== 0 || row.expiresAt.getTime() < Date.now()) return null;
  const updated = await db
    .update(schema.authGuard)
    .set({ used: 1 })
    .where(and(eq(schema.authGuard.id, row.id), eq(schema.authGuard.used, 0)))
    .returning({ id: schema.authGuard.id });
  if (!updated[0]) return null;
  return { createdAt: row.createdAt, answerHash: row.answerHash };
}

async function recordAttempt(
  ctx: Ctx,
  scope: string,
  key: string,
  success: boolean,
) {
  const db = ctx.db<typeof schema>();
  await db
    .delete(schema.authAttempts)
    .where(lt(schema.authAttempts.createdAt, new Date(Date.now() - 86400000)));
  await db.insert(schema.authAttempts).values({
    scope,
    keyHash: await sha256Hex(key.toLowerCase()),
    success: success ? 1 : 0,
  });
}

async function countAttempts(
  ctx: Ctx,
  scope: string,
  key: string,
  windowMs: number,
  onlyFailures: boolean,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const conditions = [
    eq(schema.authAttempts.scope, scope),
    eq(schema.authAttempts.keyHash, await sha256Hex(key.toLowerCase())),
    gt(schema.authAttempts.createdAt, new Date(Date.now() - windowMs)),
  ];
  if (onlyFailures) conditions.push(eq(schema.authAttempts.success, 0));
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.authAttempts)
    .where(and(...conditions));
  return rows[0]?.count ?? 0;
}

async function issueChallenge(ctx: Ctx) {
  const a = 3 + Math.floor(Math.random() * 17);
  const b = 3 + Math.floor(Math.random() * 17);
  const multiply = Math.random() < 0.35;
  const answer = multiply ? a * b : a + b;
  const token = await issueGuardToken(ctx, "challenge", String(answer), CHALLENGE_TTL_MS);
  return {
    token,
    question: multiply ? `What is ${a} × ${b}?` : `What is ${a} + ${b}?`,
  };
}

const humanCheckShape = z.object({ token: z.string(), question: z.string() });

const authResultShape = z.object({
  ok: z.boolean(),
  message: z.string(),
  token: z.string().nullable(),
  account: accountShape.nullable(),
  claimedGames: z.number(),
  claimedStamps: z.number(),
  guestGames: z.number(),
  guestStamps: z.number(),
  guestBelongsToAnotherAccount: z.boolean(),
  challenge: humanCheckShape.nullable(),
});

type AuthResult = z.infer<typeof authResultShape>;

function authFailure(message: string, challenge: AuthResult["challenge"] = null): AuthResult {
  return {
    ok: false,
    message,
    token: null,
    account: null,
    claimedGames: 0,
    claimedStamps: 0,
    guestGames: 0,
    guestStamps: 0,
    guestBelongsToAnotherAccount: false,
    challenge,
  };
}

const antiBotFields = {
  formToken: z.string().min(20).max(128),
  // Honeypot: real users never see or fill this field.
  website: z.string().max(200).optional(),
  challengeToken: z.string().min(20).max(128).optional(),
  challengeAnswer: z.string().trim().max(20).optional(),
};

/**
 * Shared gate for register/login. Returns an AuthResult failure when the
 * attempt must stop (honeypot, too-fast form, missing/wrong/expired human
 * check), or null when it may proceed to the credential check.
 */
async function antiBotGate(
  ctx: Ctx,
  args: {
    formToken: string;
    website?: string;
    challengeToken?: string;
    challengeAnswer?: string;
  },
  challengeRequired: boolean,
): Promise<AuthResult | null> {
  if (args.website && args.website.trim().length > 0) {
    return authFailure("Something went wrong. Please try again.");
  }
  const form = await consumeGuardToken(ctx, "form", args.formToken);
  if (!form) {
    return authFailure("This form expired. Please try again.");
  }
  if (Date.now() - form.createdAt.getTime() < FORM_MIN_FILL_MS) {
    return authFailure("That was a little too fast — please try again.");
  }
  if (challengeRequired) {
    if (!args.challengeToken || !args.challengeAnswer) {
      return authFailure(
        "One quick human check before you continue:",
        await issueChallenge(ctx),
      );
    }
    const challenge = await consumeGuardToken(ctx, "challenge", args.challengeToken);
    const expected = challenge?.answerHash ?? "";
    const given = await sha256Hex(
      `${args.challengeToken}:${args.challengeAnswer.trim()}`,
    );
    if (!challenge || !timingSafeEqual(given, expected)) {
      return authFailure(
        "That answer was not right, or the check expired. Try this one:",
        await issueChallenge(ctx),
      );
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function guestProgressSummary(ctx: Ctx, vid: string) {
  const db = ctx.db<typeof schema>();
  const games = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.results)
    .where(eq(schema.results.visitorId, vid));
  const stampRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.stamps)
    .where(eq(schema.stamps.visitorId, vid));
  return { games: games[0]?.count ?? 0, stamps: stampRows[0]?.count ?? 0 };
}

/**
 * Move every record owned by a guest visitor id into an account's data id:
 * results, stamps, badge unlocks/pins and duels. Daily/Trio dates the account
 * already has are kept once (the account's copy wins), stamps and badges are
 * unioned, so nothing is lost or duplicated.
 */
async function mergeGuestIntoAccount(
  ctx: Ctx,
  guestVid: string,
  accountVid: string,
): Promise<{ games: number; stamps: number }> {
  const db = ctx.db<typeof schema>();
  const accountDaily = await db
    .select({ mode: schema.results.mode, dateKey: schema.results.dateKey })
    .from(schema.results)
    .where(
      and(
        eq(schema.results.visitorId, accountVid),
        or(eq(schema.results.mode, "daily"), eq(schema.results.mode, "trio")),
      ),
    );
  const taken = new Set(accountDaily.map((r) => `${r.mode}:${r.dateKey}`));
  const guestResults = await db
    .select()
    .from(schema.results)
    .where(eq(schema.results.visitorId, guestVid));
  let games = 0;
  for (const row of guestResults) {
    if (
      (row.mode === "daily" || row.mode === "trio") &&
      taken.has(`${row.mode}:${row.dateKey}`)
    ) {
      await db.delete(schema.results).where(eq(schema.results.id, row.id));
    } else {
      await db
        .update(schema.results)
        .set({ visitorId: accountVid })
        .where(eq(schema.results.id, row.id));
      games++;
    }
  }
  const guestStamps = await db
    .select()
    .from(schema.stamps)
    .where(eq(schema.stamps.visitorId, guestVid));
  let stamps = 0;
  for (const stamp of guestStamps) {
    const inserted = await db
      .insert(schema.stamps)
      .values({ visitorId: accountVid, code3: stamp.code3, source: stamp.source })
      .onConflictDoNothing({
        target: [schema.stamps.visitorId, schema.stamps.code3],
      })
      .returning({ id: schema.stamps.id });
    if (inserted[0]) stamps++;
  }
  await db.delete(schema.stamps).where(eq(schema.stamps.visitorId, guestVid));

  const guestBadges = await db
    .select()
    .from(schema.badgeUnlocks)
    .where(eq(schema.badgeUnlocks.visitorId, guestVid));
  for (const badge of guestBadges) {
    await db
      .insert(schema.badgeUnlocks)
      .values({
        visitorId: accountVid,
        badgeId: badge.badgeId,
        unlockedAt: badge.unlockedAt,
        celebrated: badge.celebrated,
      })
      .onConflictDoNothing({
        target: [schema.badgeUnlocks.visitorId, schema.badgeUnlocks.badgeId],
      });
  }
  await db
    .delete(schema.badgeUnlocks)
    .where(eq(schema.badgeUnlocks.visitorId, guestVid));

  const accountPins = await db
    .select({ id: schema.badgePins.id })
    .from(schema.badgePins)
    .where(eq(schema.badgePins.visitorId, accountVid))
    .limit(1);
  if (accountPins.length === 0) {
    await db
      .update(schema.badgePins)
      .set({ visitorId: accountVid })
      .where(eq(schema.badgePins.visitorId, guestVid));
  } else {
    await db.delete(schema.badgePins).where(eq(schema.badgePins.visitorId, guestVid));
  }

  await db
    .update(schema.challenges)
    .set({ creatorVisitorId: accountVid })
    .where(eq(schema.challenges.creatorVisitorId, guestVid));
  await db
    .update(schema.challenges)
    .set({ opponentVisitorId: accountVid })
    .where(eq(schema.challenges.opponentVisitorId, guestVid));
  return { games, stamps };
}

// Guests may only play the four basic modes; every other mode's results are
// accepted only from a visitor id owned by a registered account.
const GUEST_LOCKED_MODES = new Set([
  "outline",
  "timeattack",
  "challenge",
  "mappin",
  "borderchain",
  "currency",
  "language",
  "trio",
]);

async function assertModeAllowed(
  ctx: Ctx,
  vid: string,
  mode: string,
  token?: string,
) {
  if (!GUEST_LOCKED_MODES.has(mode)) return;
  // A caller-supplied visitor id is not proof of registration: locked modes
  // require a valid login session, and the account identity is derived from
  // that session — it must own the data id the result is recorded under.
  const user = token ? await sessionUser(ctx, token) : null;
  if (!user || user.dataVisitorId !== vid) {
    throw new Error(
      "This mode is for registered players. Create a free account or log in to play it.",
    );
  }
}

function currentStreak(dateKeys: string[], today: string): number {
  const played = new Set(dateKeys);
  const dayMs = 86400000;
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  let cursor = played.has(today) ? todayMs : todayMs - dayMs;
  let streak = 0;
  while (played.has(new Date(cursor).toISOString().slice(0, 10))) {
    streak++;
    cursor -= dayMs;
  }
  return streak;
}

function assertRecentDateKey(value: string) {
  const parsed = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value) {
    throw new Error("That result date is not valid.");
  }
  const today = Date.parse(`${todayKey()}T00:00:00Z`);
  // A game may finish just after UTC midnight; anything older would let a
  // client backfill streaks, and a future date is never legitimate.
  if (parsed > today || parsed < today - 86400000) {
    throw new Error("That result date is outside the playable window.");
  }
}

function assertResultShape(args: {
  mode: z.infer<typeof modeEnum>;
  score: number;
  total: number;
  stampCodes: string[];
}) {
  const { mode, score, total } = args;
  const quizModes = ["flag", "capital", "outline", "currency", "language"];
  let valid = true;
  if (mode === "challenge") valid = false;
  else if (mode === "daily") valid = total === 100 && (score === 0 || (score >= 25 && score <= 100));
  else if (quizModes.includes(mode)) valid = total === 10 && score >= 0 && score <= 10;
  else if (mode === "higherlower" || mode === "borderchain")
    valid = total === score && score >= 0 && score <= 192;
  else if (mode === "timeattack") valid = total >= score && total <= 240 && score >= 0;
  else if (mode === "mappin") valid = total === 5000 && score >= 0 && score <= 5000;
  else if (mode === "trio") valid = total === 3 && score >= 0 && score <= 3;
  if (!valid) throw new Error("That score does not match the game mode.");

  const stampLimit =
    mode === "daily"
      ? score > 0
        ? 1
        : 0
      : mode === "mappin"
        ? 5
        : mode === "borderchain" || mode === "higherlower" || mode === "timeattack"
          ? score
          : score;
  if (new Set(args.stampCodes).size > stampLimit) {
    throw new Error("That result claims more passport stamps than it earned.");
  }
  if (args.stampCodes.some((code) => !VALID_STAMP_CODES.has(code))) {
    throw new Error("That result contains an unknown country stamp.");
  }
}

export const Actions = {
  getState: defineAction({
    description:
      "Returns this visitor's GeoQuest records: daily history, best score per mode, passport stamps, badges stats, duels, and recent results.",
    request: z.object({ visitorId }),
    response: z.object({
      dailyHistory: z.array(
        z.object({
          dateKey: z.string(),
          score: z.number(),
          total: z.number(),
          detail: z.string(),
        }),
      ),
      best: z.object({
        flag: z.number().nullable(),
        capital: z.number().nullable(),
        outline: z.number().nullable(),
        higherlower: z.number().nullable(),
        timeattack: z.number().nullable(),
        challenge: z.number().nullable(),
        mappin: z.number().nullable(),
        borderchain: z.number().nullable(),
        currency: z.number().nullable(),
        language: z.number().nullable(),
        trio: z.number().nullable(),
      }),
      gamesPlayed: z.number(),
      trioToday: z
        .object({ dateKey: z.string(), score: z.number(), total: z.number() })
        .nullable(),
      recent: z.array(resultShape),
      stamps: z.array(
        z.object({ code3: z.string(), source: z.string(), createdAt: z.string() }),
      ),
      stats: z.object({
        dailyWins: z.number(),
        trioPerfect: z.number(),
        challengeWins: z.number(),
        challengePlayed: z.number(),
        gamesByMode: z.object({
          daily: z.number(),
          flag: z.number(),
          capital: z.number(),
          outline: z.number(),
          higherlower: z.number(),
          timeattack: z.number(),
          challenge: z.number(),
          mappin: z.number(),
          borderchain: z.number(),
          currency: z.number(),
          language: z.number(),
          trio: z.number(),
        }),
        // Summed score per mode (correct answers, except Daily/Map Pin points).
        modeTotals: z.object({
          daily: z.number(),
          flag: z.number(),
          capital: z.number(),
          outline: z.number(),
          higherlower: z.number(),
          timeattack: z.number(),
          challenge: z.number(),
          mappin: z.number(),
          borderchain: z.number(),
          currency: z.number(),
          language: z.number(),
          trio: z.number(),
        }),
      }),
      badgeUnlocks: z.array(
        z.object({
          badgeId: z.string(),
          // Null when the badge was earned before unlock dates were tracked.
          unlockedAt: z.string().nullable(),
          celebrated: z.boolean(),
        }),
      ),
      pinnedBadges: z.array(z.string()),
      myChallenges: z.array(
        z.object({
          code: z.string(),
          role: z.enum(["creator", "opponent"]),
          creatorName: z.string(),
          creatorScore: z.number(),
          opponentName: z.string().nullable(),
          opponentScore: z.number().nullable(),
          total: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const dailyRows = await db
        .select()
        .from(schema.results)
        .where(
          and(
            eq(schema.results.visitorId, args.visitorId),
            eq(schema.results.mode, "daily"),
          ),
        )
        .orderBy(schema.results.dateKey);
      const recentRows = await db
        .select()
        .from(schema.results)
        .where(eq(schema.results.visitorId, args.visitorId))
        .orderBy(desc(schema.results.id))
        .limit(20);
      const modeRows = await db
        .select({
          mode: schema.results.mode,
          count: sql<number>`count(*)::int`,
          best: sql<number>`coalesce(max(${schema.results.score}), 0)::int`,
          totalScore: sql<number>`coalesce(sum(${schema.results.score}), 0)::int`,
        })
        .from(schema.results)
        .where(eq(schema.results.visitorId, args.visitorId))
        .groupBy(schema.results.mode);
      const trioRows = await db
        .select()
        .from(schema.results)
        .where(
          and(
            eq(schema.results.visitorId, args.visitorId),
            eq(schema.results.mode, "trio"),
            eq(schema.results.dateKey, todayKey()),
          ),
        )
        .limit(1);
      const trioPerfectRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.results)
        .where(
          and(
            eq(schema.results.visitorId, args.visitorId),
            eq(schema.results.mode, "trio"),
            sql`${schema.results.score} >= ${schema.results.total}`,
            sql`${schema.results.total} > 0`,
          ),
        );
      const stampRows = await db
        .select()
        .from(schema.stamps)
        .where(eq(schema.stamps.visitorId, args.visitorId))
        .orderBy(desc(schema.stamps.id))
        .limit(300);
      const duelRows = await db
        .select()
        .from(schema.challenges)
        .where(
          or(
            eq(schema.challenges.creatorVisitorId, args.visitorId),
            eq(schema.challenges.opponentVisitorId, args.visitorId),
          ),
        )
        .orderBy(desc(schema.challenges.id))
        .limit(30);
      const completedDuels = await db
        .select({
          creatorVisitorId: schema.challenges.creatorVisitorId,
          creatorScore: schema.challenges.creatorScore,
          opponentScore: schema.challenges.opponentScore,
        })
        .from(schema.challenges)
        .where(
          and(
            or(
              eq(schema.challenges.creatorVisitorId, args.visitorId),
              eq(schema.challenges.opponentVisitorId, args.visitorId),
            ),
            isNotNull(schema.challenges.opponentScore),
          ),
        );
      const duelCountRows = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.challenges)
        .where(
          or(
            eq(schema.challenges.creatorVisitorId, args.visitorId),
            eq(schema.challenges.opponentVisitorId, args.visitorId),
          ),
        );
      const daily = dailyRows.map((r) => ({
        dateKey: r.dateKey,
        score: r.score,
        total: r.total,
        detail: r.detail,
      }));
      const badgeUnlockRows = await db
        .select()
        .from(schema.badgeUnlocks)
        .where(eq(schema.badgeUnlocks.visitorId, args.visitorId))
        .orderBy(asc(schema.badgeUnlocks.id));
      const pinRows = await db
        .select()
        .from(schema.badgePins)
        .where(eq(schema.badgePins.visitorId, args.visitorId))
        .orderBy(asc(schema.badgePins.position), asc(schema.badgePins.id));
      const modeStats = new Map(modeRows.map((r) => [r.mode, r]));
      const bestOf = (mode: z.infer<typeof modeEnum>) => modeStats.get(mode)?.best ?? null;
      const countOf = (mode: z.infer<typeof modeEnum>) => modeStats.get(mode)?.count ?? 0;
      const totalOf = (mode: z.infer<typeof modeEnum>) =>
        modeStats.get(mode)?.totalScore ?? 0;
      let challengeWins = 0;
      for (const d of completedDuels) {
        if (d.opponentScore === null) continue;
        const mine = d.creatorVisitorId === args.visitorId ? d.creatorScore : d.opponentScore;
        const theirs =
          d.creatorVisitorId === args.visitorId ? d.opponentScore : d.creatorScore;
        if (mine > theirs) challengeWins++;
      }
      const trioToday = trioRows[0];
      return {
        dailyHistory: daily,
        best: {
          flag: bestOf("flag"),
          capital: bestOf("capital"),
          outline: bestOf("outline"),
          higherlower: bestOf("higherlower"),
          timeattack: bestOf("timeattack"),
          challenge: bestOf("challenge"),
          mappin: bestOf("mappin"),
          borderchain: bestOf("borderchain"),
          currency: bestOf("currency"),
          language: bestOf("language"),
          trio: bestOf("trio"),
        },
        gamesPlayed: modeRows.reduce((sum, r) => sum + r.count, 0),
        trioToday: trioToday
          ? { dateKey: trioToday.dateKey, score: trioToday.score, total: trioToday.total }
          : null,
        recent: recentRows.map((r) => ({
          mode: r.mode,
          dateKey: r.dateKey,
          score: r.score,
          total: r.total,
          detail: r.detail,
          createdAt: r.createdAt.toISOString(),
        })),
        stamps: stampRows
          .filter((stamp) => VALID_STAMP_CODES.has(stamp.code3))
          .map((stamp) => ({
            code3: stamp.code3,
            source: stamp.source,
            createdAt: stamp.createdAt.toISOString(),
          })),
        stats: {
          dailyWins: daily.filter((d) => d.score > 0).length,
          trioPerfect: trioPerfectRows[0]?.count ?? 0,
          challengeWins,
          challengePlayed: duelCountRows[0]?.count ?? duelRows.length,
          gamesByMode: {
            daily: countOf("daily"),
            flag: countOf("flag"),
            capital: countOf("capital"),
            outline: countOf("outline"),
            higherlower: countOf("higherlower"),
            timeattack: countOf("timeattack"),
            challenge: countOf("challenge"),
            mappin: countOf("mappin"),
            borderchain: countOf("borderchain"),
            currency: countOf("currency"),
            language: countOf("language"),
            trio: countOf("trio"),
          },
          modeTotals: {
            daily: totalOf("daily"),
            flag: totalOf("flag"),
            capital: totalOf("capital"),
            outline: totalOf("outline"),
            higherlower: totalOf("higherlower"),
            timeattack: totalOf("timeattack"),
            challenge: totalOf("challenge"),
            mappin: totalOf("mappin"),
            borderchain: totalOf("borderchain"),
            currency: totalOf("currency"),
            language: totalOf("language"),
            trio: totalOf("trio"),
          },
        },
        badgeUnlocks: badgeUnlockRows
          .filter((row) => VALID_BADGE_IDS.has(row.badgeId))
          .map((row) => ({
            badgeId: row.badgeId,
            unlockedAt: row.unlockedAt ? row.unlockedAt.toISOString() : null,
            celebrated: row.celebrated !== 0,
          })),
        pinnedBadges: pinRows
          .map((row) => row.badgeId)
          .filter((badgeId) => VALID_BADGE_IDS.has(badgeId))
          .slice(0, 3),
        myChallenges: duelRows.map((d) => ({
          code: d.code,
          role:
            d.creatorVisitorId === args.visitorId
              ? ("creator" as const)
              : ("opponent" as const),
          creatorName: d.creatorName,
          creatorScore: d.creatorScore,
          opponentName: d.opponentName,
          opponentScore: d.opponentScore,
          total: d.total,
          createdAt: d.createdAt.toISOString(),
        })),
      };
    },
  }),

  recordResult: defineAction({
    description:
      "Records a finished game for this visitor and adds passport stamps for correctly answered countries. Daily and Daily Trio results for the same date are kept once and never overwritten.",
    request: z.object({
      visitorId,
      mode: modeEnum,
      dateKey,
      score: z.number().int().min(0).max(100000),
      total: z.number().int().min(0).max(100000),
      detail: z.string().max(120).default(""),
      stampCodes,
      clientEventId,
      // Required server-side for registered-only modes.
      token: sessionToken.optional(),
    }),
    response: z.object({ recorded: z.boolean(), newStamps: z.array(z.string()) }),
    async handler(ctx, args) {
      assertRecentDateKey(args.dateKey);
      assertResultShape(args);
      await assertModeAllowed(ctx, args.visitorId, args.mode, args.token);
      const db = ctx.db<typeof schema>();

      if (args.clientEventId) {
        const sameEvent = await db
          .select({ id: schema.results.id, visitorId: schema.results.visitorId })
          .from(schema.results)
          .where(eq(schema.results.clientEventId, args.clientEventId))
          .limit(1);
        if (sameEvent[0]) {
          if (sameEvent[0].visitorId !== args.visitorId) {
            throw new Error("That save key belongs to another visitor.");
          }
          const newStamps = await addStamps(ctx, args.visitorId, args.stampCodes, args.mode);
          ctx.invalidateQueries();
          return { recorded: true, newStamps };
        }
      }

      // Anti-bot: real games take time. Reject result bursts that no human
      // could produce (idempotent retries above are exempt).
      const recent = await db
        .select({ createdAt: schema.results.createdAt })
        .from(schema.results)
        .where(eq(schema.results.visitorId, args.visitorId))
        .orderBy(desc(schema.results.id))
        .limit(6);
      const nowMs = Date.now();
      const lastAt = recent[0]?.createdAt.getTime() ?? 0;
      const inLastMinute = recent.filter(
        (r) => nowMs - r.createdAt.getTime() < 60000,
      ).length;
      if ((lastAt > 0 && nowMs - lastAt < 2000) || inLastMinute >= 6) {
        throw new Error(
          "Results are coming in too fast to be real games. Please slow down and try again.",
        );
      }

      const inserted = await db
        .insert(schema.results)
        .values({
          visitorId: args.visitorId,
          mode: args.mode,
          dateKey: args.dateKey,
          score: args.score,
          total: args.total,
          detail: args.detail,
          clientEventId: args.clientEventId ?? null,
        })
        .onConflictDoNothing()
        .returning({ id: schema.results.id });
      const recorded = inserted.length > 0;
      // A replayed Daily/Trio must not farm the stamp after seeing the answer.
      const newStamps = recorded
        ? await addStamps(ctx, args.visitorId, args.stampCodes, args.mode)
        : [];
      ctx.invalidateQueries();
      return { recorded, newStamps };
    },
  }),

  createChallenge: defineAction({
    description:
      "Creates a Challenge-a-Friend duel from the creator's finished 5-question run and returns its shareable code.",
    request: z.object({
      visitorId,
      creatorName: playerName,
      seed: z.number().int().min(0).max(2147483647),
      score: z.number().int().min(0).max(5),
      stampCodes,
      clientEventId,
      token: sessionToken.optional(),
    }),
    response: z.object({ code: z.string(), newStamps: z.array(z.string()) }),
    async handler(ctx, args) {
      await assertModeAllowed(ctx, args.visitorId, "challenge", args.token);
      if (new Set(args.stampCodes).size > args.score) {
        throw new Error("That duel claims more passport stamps than it earned.");
      }
      if (args.stampCodes.some((code) => !VALID_STAMP_CODES.has(code))) {
        throw new Error("That duel contains an unknown country stamp.");
      }
      const db = ctx.db<typeof schema>();

      if (args.clientEventId) {
        const existing = await db
          .select()
          .from(schema.challenges)
          .where(eq(schema.challenges.clientEventId, args.clientEventId))
          .limit(1);
        if (existing[0]) {
          if (existing[0].creatorVisitorId !== args.visitorId) {
            throw new Error("That save key belongs to another visitor.");
          }
          const newStamps = await addStamps(ctx, args.visitorId, args.stampCodes, "challenge");
          ctx.invalidateQueries();
          return { code: existing[0].code, newStamps };
        }
      }

      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let attempt = 0; attempt < 16 && !code; attempt++) {
        const candidate = Array.from({ length: 6 }, () =>
          alphabet.charAt(Math.floor(Math.random() * alphabet.length)),
        ).join("");
        const inserted = await db
          .insert(schema.challenges)
          .values({
            code: candidate,
            seed: args.seed,
            creatorVisitorId: args.visitorId,
            creatorName: args.creatorName,
            creatorScore: args.score,
            total: 5,
            clientEventId: args.clientEventId ?? null,
          })
          .onConflictDoNothing()
          .returning({ code: schema.challenges.code });
        if (inserted[0]) code = inserted[0].code;
      }
      if (!code) {
        // A concurrent retry with the same event id may have won the insert.
        if (args.clientEventId) {
          const existing = await db
            .select({ code: schema.challenges.code })
            .from(schema.challenges)
            .where(eq(schema.challenges.clientEventId, args.clientEventId))
            .limit(1);
          if (existing[0]) code = existing[0].code;
        }
      }
      if (!code) throw new Error("Could not create a challenge code — please try again.");

      await db
        .insert(schema.results)
        .values({
          visitorId: args.visitorId,
          mode: "challenge",
          dateKey: todayKey(),
          score: args.score,
          total: 5,
          detail: `Duel ${code} created`,
          clientEventId: args.clientEventId ? `${args.clientEventId}:result` : null,
        })
        .onConflictDoNothing();
      const newStamps = await addStamps(ctx, args.visitorId, args.stampCodes, "challenge");
      ctx.invalidateQueries();
      return { code, newStamps };
    },
  }),

  getChallenge: defineAction({
    description:
      "Looks up a Challenge-a-Friend duel by its code so a friend can play the same 5 questions.",
    request: z.object({ visitorId, code: challengeCode }),
    response: challengeShape,
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.challenges)
        .where(eq(schema.challenges.code, args.code))
        .limit(1);
      return challengeView(rows[0], args.visitorId, args.code);
    },
  }),

  submitChallenge: defineAction({
    description:
      "Records the friend's score in a Challenge-a-Friend duel and returns the final comparison.",
    request: z.object({
      visitorId,
      code: challengeCode,
      opponentName: playerName,
      score: z.number().int().min(0).max(5),
      stampCodes,
      clientEventId,
      token: sessionToken.optional(),
    }),
    response: challengeShape.extend({ newStamps: z.array(z.string()) }),
    async handler(ctx, args) {
      await assertModeAllowed(ctx, args.visitorId, "challenge", args.token);
      if (new Set(args.stampCodes).size > args.score) {
        throw new Error("That duel claims more passport stamps than it earned.");
      }
      if (args.stampCodes.some((code) => !VALID_STAMP_CODES.has(code))) {
        throw new Error("That duel contains an unknown country stamp.");
      }
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.challenges)
        .where(eq(schema.challenges.code, args.code))
        .limit(1);
      const row = rows[0];
      if (!row) return { ...challengeView(undefined, args.visitorId, args.code), newStamps: [] };
      if (row.creatorVisitorId === args.visitorId) {
        return {
          ...challengeView(row, args.visitorId, args.code),
          message: "This is your own challenge — send the code to a friend instead.",
          newStamps: [],
        };
      }
      if (row.opponentScore !== null) {
        // The same opponent retrying after a lost response gets their own
        // saved result back; a different latecomer cannot overwrite it.
        if (row.opponentVisitorId === args.visitorId) {
          const newStamps = await addStamps(ctx, args.visitorId, args.stampCodes, "challenge");
          ctx.invalidateQueries();
          return { ...challengeView(row, args.visitorId, args.code), newStamps };
        }
        return {
          ...challengeView(row, args.visitorId, args.code),
          message: "This duel already has a result.",
          newStamps: [],
        };
      }

      const updated = await db
        .update(schema.challenges)
        .set({
          opponentVisitorId: args.visitorId,
          opponentName: args.opponentName,
          opponentScore: args.score,
          completedAt: new Date(),
        })
        .where(and(eq(schema.challenges.id, row.id), isNull(schema.challenges.opponentScore)))
        .returning();
      if (!updated[0]) {
        const latest = await db
          .select()
          .from(schema.challenges)
          .where(eq(schema.challenges.id, row.id))
          .limit(1);
        const latestRow = latest[0];
        if (latestRow?.opponentVisitorId === args.visitorId) {
          const newStamps = await addStamps(ctx, args.visitorId, args.stampCodes, "challenge");
          ctx.invalidateQueries();
          return { ...challengeView(latestRow, args.visitorId, args.code), newStamps };
        }
        return {
          ...challengeView(latestRow, args.visitorId, args.code),
          message: "This duel already has a result.",
          newStamps: [],
        };
      }

      await db
        .insert(schema.results)
        .values({
          visitorId: args.visitorId,
          mode: "challenge",
          dateKey: todayKey(),
          score: args.score,
          total: row.total,
          detail: `Duel ${row.code} vs ${row.creatorName}`,
          clientEventId: args.clientEventId
            ? `${args.clientEventId}:result`
            : `duel:${row.code}:${args.visitorId}`,
        })
        .onConflictDoNothing();
      const newStamps = await addStamps(ctx, args.visitorId, args.stampCodes, "challenge");
      ctx.invalidateQueries();
      return { ...challengeView(updated[0], args.visitorId, args.code), newStamps };
    },
  }),

  syncBadges: defineAction({
    description:
      "Records which badges this visitor has unlocked (computed from their stats) so unlock dates are kept and each new badge is celebrated exactly once. Badges earned from progress predating badge tracking are backfilled without an invented date or celebration.",
    request: z.object({ visitorId, badgeIds }),
    response: z.object({ fresh: z.array(z.string()), backfilled: z.number() }),
    async handler(ctx, args) {
      const claimed = [...new Set(args.badgeIds)];
      if (claimed.some((badgeId) => !VALID_BADGE_IDS.has(badgeId))) {
        throw new Error("That badge does not exist.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select({ badgeId: schema.badgeUnlocks.badgeId })
        .from(schema.badgeUnlocks)
        .where(eq(schema.badgeUnlocks.visitorId, args.visitorId));
      const known = new Set(existing.map((row) => row.badgeId));
      const missing = claimed.filter((badgeId) => !known.has(badgeId));
      if (missing.length === 0) return { fresh: [], backfilled: 0 };

      // First sync for a visitor whose games predate today: those badges
      // were earned sometime in the past, so record them silently with no
      // unlock date instead of celebrating old achievements as new.
      let backfill = false;
      if (existing.length === 0) {
        const earliest = await db
          .select({ at: sql<number | null>`min(${schema.results.createdAt})` })
          .from(schema.results)
          .where(eq(schema.results.visitorId, args.visitorId));
        const startOfToday = Date.parse(`${todayKey()}T00:00:00Z`);
        backfill = earliest[0]?.at != null && earliest[0].at < startOfToday;
      }

      const fresh: string[] = [];
      let backfilled = 0;
      for (const badgeId of missing) {
        const inserted = await db
          .insert(schema.badgeUnlocks)
          .values({
            visitorId: args.visitorId,
            badgeId,
            unlockedAt: backfill ? null : new Date(),
            celebrated: backfill ? 1 : 0,
          })
          .onConflictDoNothing({
            target: [schema.badgeUnlocks.visitorId, schema.badgeUnlocks.badgeId],
          })
          .returning({ badgeId: schema.badgeUnlocks.badgeId });
        if (inserted[0]) {
          if (backfill) backfilled++;
          else fresh.push(inserted[0].badgeId);
        }
      }
      ctx.invalidateQueries();
      return { fresh, backfilled };
    },
  }),

  markBadgesCelebrated: defineAction({
    description:
      "Marks this visitor's badge unlock celebrations as shown so they are never repeated.",
    request: z.object({ visitorId, badgeIds }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const ids = [...new Set(args.badgeIds)].filter((badgeId) =>
        VALID_BADGE_IDS.has(badgeId),
      );
      if (ids.length > 0) {
        const db = ctx.db<typeof schema>();
        await db
          .update(schema.badgeUnlocks)
          .set({ celebrated: 1 })
          .where(
            and(
              eq(schema.badgeUnlocks.visitorId, args.visitorId),
              inArray(schema.badgeUnlocks.badgeId, ids),
            ),
          );
        ctx.invalidateQueries();
      }
      return { ok: true };
    },
  }),

  setPinnedBadges: defineAction({
    description:
      "Sets this visitor's pinned favourite badges (maximum 3, in display order) shown on Home and Records.",
    request: z.object({
      visitorId,
      badgeIds: z.array(z.string().min(1).max(48)).max(3),
      token: sessionToken.optional(),
    }),
    response: z.object({ pinnedBadges: z.array(z.string()) }),
    async handler(ctx, args) {
      const ids = [...new Set(args.badgeIds)];
      if (ids.some((badgeId) => !VALID_BADGE_IDS.has(badgeId))) {
        throw new Error("That badge does not exist.");
      }
      const pinOwner = args.token ? await sessionUser(ctx, args.token) : null;
      if (!pinOwner || pinOwner.dataVisitorId !== args.visitorId) {
        throw new Error("Pinned favourite badges are for registered players.");
      }
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.badgePins)
        .where(eq(schema.badgePins.visitorId, args.visitorId));
      for (const [position, badgeId] of ids.entries()) {
        await db
          .insert(schema.badgePins)
          .values({ visitorId: args.visitorId, badgeId, position })
          .onConflictDoNothing({
            target: [schema.badgePins.visitorId, schema.badgePins.badgeId],
          });
      }
      ctx.invalidateQueries();
      return { pinnedBadges: ids };
    },
  }),

  getAuthForm: defineAction({
    description:
      "Issues a single-use form token for the login/register form (anti-bot minimum fill time).",
    request: z.object({}),
    response: z.object({ formToken: z.string() }),
    async handler(ctx) {
      return { formToken: await issueGuardToken(ctx, "form", null, FORM_TOKEN_TTL_MS) };
    },
  }),

  register: defineAction({
    description:
      "Creates a GeoQuest account from just a unique username and password (display name optional, no email or phone) and claims this browser's guest progress for the account.",
    request: z.object({
      visitorId,
      username: usernameField,
      displayName: z.string().trim().max(24).optional(),
      password: passwordField,
      ...antiBotFields,
    }),
    response: authResultShape,
    async handler(ctx, args): Promise<AuthResult> {
      const attempts = await countAttempts(ctx, "register", args.visitorId, 3600000, false);
      if (attempts >= REGISTER_MAX_PER_HOUR) {
        return authFailure(
          "Too many account attempts from this browser. Please wait a while and try again.",
        );
      }
      const gate = await antiBotGate(ctx, args, attempts >= REGISTER_CHALLENGE_AFTER);
      if (gate) {
        await recordAttempt(ctx, "register", args.visitorId, false);
        return gate;
      }
      const usernameError = publicNameError(args.username, "Username");
      const displayName = args.displayName?.trim() ?? "";
      const displayNameProblem = displayName
        ? publicNameError(displayName, "Display name")
        : null;
      if (usernameError || displayNameProblem) {
        await recordAttempt(ctx, "register", args.visitorId, false);
        return authFailure(usernameError ?? displayNameProblem ?? "That name is not allowed.");
      }
      const db = ctx.db<typeof schema>();
      const usernameLower = args.username.toLowerCase();
      const existing = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.usernameLower, usernameLower))
        .limit(1);
      if (existing[0]) {
        await recordAttempt(ctx, "register", args.visitorId, false);
        return authFailure("That username is already taken — try another one.");
      }
      const claimed = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.dataVisitorId, args.visitorId))
        .limit(1);
      if (claimed[0]) {
        await recordAttempt(ctx, "register", args.visitorId, false);
        return authFailure(
          "This progress already belongs to an account. Log in to that account instead.",
        );
      }
      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const inserted = await db
        .insert(schema.users)
        .values({
          username: args.username,
          usernameLower,
          displayName: displayName || args.username,
          passwordHash: await hashPassword(args.password, salt),
          passwordSalt: bytesToBase64(salt),
          dataVisitorId: args.visitorId,
        })
        .onConflictDoNothing()
        .returning();
      const user = inserted[0];
      if (!user) {
        await recordAttempt(ctx, "register", args.visitorId, false);
        return authFailure("That username is already taken — try another one.");
      }
      await recordAttempt(ctx, "register", args.visitorId, true);
      const progress = await guestProgressSummary(ctx, args.visitorId);
      const token = await createSession(ctx, user.id);
      ctx.invalidateQueries();
      return {
        ok: true,
        message: "",
        token,
        account: accountView(user),
        claimedGames: progress.games,
        claimedStamps: progress.stamps,
        guestGames: 0,
        guestStamps: 0,
        guestBelongsToAnotherAccount: false,
        challenge: null,
      };
    },
  }),

  login: defineAction({
    description:
      "Logs in with username and password and reports any guest progress in this browser that can be moved into the account.",
    request: z.object({
      visitorId: visitorId.optional(),
      username: z.string().trim().min(1).max(20),
      password: z.string().min(1).max(72),
      ...antiBotFields,
    }),
    response: authResultShape,
    async handler(ctx, args): Promise<AuthResult> {
      const failures = Math.max(
        await countAttempts(ctx, "login", args.username, 900000, true),
        args.visitorId
          ? await countAttempts(ctx, "login-visitor", args.visitorId, 900000, true)
          : 0,
      );
      const gate = await antiBotGate(ctx, args, failures >= LOGIN_CHALLENGE_AFTER);
      if (gate) return gate;
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.usernameLower, args.username.toLowerCase()))
        .limit(1);
      const user = rows[0];
      // Always run the hash so unknown usernames take the same path, and the
      // error never reveals whether the account exists.
      const salt = user ? base64ToBytes(user.passwordSalt) : new Uint8Array(16);
      const candidate = await hashPassword(args.password, salt);
      if (!user || !timingSafeEqual(candidate, user.passwordHash)) {
        await recordAttempt(ctx, "login", args.username, false);
        if (args.visitorId) {
          await recordAttempt(ctx, "login-visitor", args.visitorId, false);
        }
        // Progressive delay: repeated failures get slower and slower.
        await sleep(Math.min(400 + failures * 300, 2500));
        const nextFailures = failures + 1;
        if (nextFailures >= LOGIN_CHALLENGE_AFTER) {
          return authFailure(
            "Username or password is incorrect. One quick human check before you try again:",
            await issueChallenge(ctx),
          );
        }
        return authFailure("Username or password is incorrect.");
      }
      await recordAttempt(ctx, "login", args.username, true);
      let guestGames = 0;
      let guestStamps = 0;
      let guestBelongsToAnotherAccount = false;
      if (args.visitorId && args.visitorId !== user.dataVisitorId) {
        const owner = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.dataVisitorId, args.visitorId))
          .limit(1);
        guestBelongsToAnotherAccount = Boolean(owner[0]);
        if (!guestBelongsToAnotherAccount) {
          const progress = await guestProgressSummary(ctx, args.visitorId);
          guestGames = progress.games;
          guestStamps = progress.stamps;
        }
      }
      const token = await createSession(ctx, user.id);
      ctx.invalidateQueries();
      return {
        ok: true,
        message: "",
        token,
        account: accountView(user),
        claimedGames: 0,
        claimedStamps: 0,
        guestGames,
        guestStamps,
        guestBelongsToAnotherAccount,
        challenge: null,
      };
    },
  }),

  me: defineAction({
    description: "Returns the account for a saved login session, or null if it expired.",
    request: z.object({ token: sessionToken }),
    response: z.object({ account: accountShape.nullable() }),
    async handler(ctx, args) {
      const user = await sessionUser(ctx, args.token);
      return { account: user ? accountView(user) : null };
    },
  }),

  logout: defineAction({
    description: "Ends this login session; the browser returns to playing as a guest.",
    request: z.object({ token: sessionToken }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.sessions)
        .where(eq(schema.sessions.tokenHash, await sha256Hex(args.token)));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  mergeGuestProgress: defineAction({
    description:
      "Moves this browser's guest progress (results, streak, stamps, badges, pins, duels) into the logged-in account without duplicating anything.",
    request: z.object({ token: sessionToken, visitorId }),
    response: z.object({ games: z.number(), stamps: z.number() }),
    async handler(ctx, args) {
      const user = await sessionUser(ctx, args.token);
      if (!user) throw new Error("Your session expired — log in again.");
      if (args.visitorId === user.dataVisitorId) return { games: 0, stamps: 0 };
      const db = ctx.db<typeof schema>();
      const owner = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.dataVisitorId, args.visitorId))
        .limit(1);
      if (owner[0]) {
        throw new Error("That progress already belongs to another account.");
      }
      const merged = await mergeGuestIntoAccount(ctx, args.visitorId, user.dataVisitorId);
      ctx.invalidateQueries();
      return merged;
    },
  }),


  updateDisplayName: defineAction({
    description:
      "Changes the logged-in player's public display name shown on the leaderboard.",
    request: z.object({ token: sessionToken, displayName: displayNameField }),
    response: z.object({ ok: z.boolean(), message: z.string(), account: accountShape }),
    async handler(ctx, args) {
      const user = await requireSessionUser(ctx, args.token);
      const problem = publicNameError(args.displayName, "Display name");
      if (problem) return { ok: false, message: problem, account: accountView(user) };
      const db = ctx.db<typeof schema>();
      const updated = await db
        .update(schema.users)
        .set({ displayName: args.displayName })
        .where(eq(schema.users.id, user.id))
        .returning();
      const next = updated[0] ?? { ...user, displayName: args.displayName };
      ctx.invalidateQueries();
      return {
        ok: true,
        message: "Display name updated. The leaderboard now shows your new name.",
        account: accountView(next),
      };
    },
  }),

  changePassword: defineAction({
    description:
      "Changes the logged-in player's password after checking the current password, and signs out every other session.",
    request: z.object({
      token: sessionToken,
      currentPassword: z.string().min(1).max(72),
      newPassword: passwordField,
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const user = await requireSessionUser(ctx, args.token);
      if (!(await verifyPassword(user, args.currentPassword))) {
        await sleep(700);
        return { ok: false, message: "Current password is incorrect." };
      }
      if (args.currentPassword === args.newPassword) {
        return {
          ok: false,
          message: "Choose a new password that is different from your current one.",
        };
      }
      const salt = new Uint8Array(16);
      crypto.getRandomValues(salt);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.users)
        .set({
          passwordHash: await hashPassword(args.newPassword, salt),
          passwordSalt: bytesToBase64(salt),
        })
        .where(eq(schema.users.id, user.id));
      // Keep this browser signed in; every other session must log in again
      // with the new password.
      await db
        .delete(schema.sessions)
        .where(
          and(
            eq(schema.sessions.userId, user.id),
            ne(schema.sessions.tokenHash, await sha256Hex(args.token)),
          ),
        );
      ctx.invalidateQueries();
      return {
        ok: true,
        message: "Password changed. Other sessions have been signed out.",
      };
    },
  }),

  logoutAllSessions: defineAction({
    description: "Signs the logged-in player out on every browser and device.",
    request: z.object({ token: sessionToken }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const user = await requireSessionUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      ctx.invalidateQueries();
      return { ok: true, message: "Signed out everywhere." };
    },
  }),

  exportAccountData: defineAction({
    description:
      "Returns a JSON copy of the logged-in player's account and game data for download or copying; password and session hashes are never included.",
    request: z.object({ token: sessionToken }),
    response: z.object({
      filename: z.string(),
      exportedAt: z.string(),
      json: z.string(),
    }),
    async handler(ctx, args) {
      const user = await requireSessionUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const vid = user.dataVisitorId;
      const [results, stamps, badgeUnlocks, badgePins, duels, reports, contacts] =
        await Promise.all([
          db
            .select()
            .from(schema.results)
            .where(eq(schema.results.visitorId, vid))
            .orderBy(asc(schema.results.createdAt)),
          db
            .select()
            .from(schema.stamps)
            .where(eq(schema.stamps.visitorId, vid))
            .orderBy(asc(schema.stamps.createdAt)),
          db
            .select()
            .from(schema.badgeUnlocks)
            .where(eq(schema.badgeUnlocks.visitorId, vid))
            .orderBy(asc(schema.badgeUnlocks.createdAt)),
          db
            .select()
            .from(schema.badgePins)
            .where(eq(schema.badgePins.visitorId, vid))
            .orderBy(asc(schema.badgePins.position)),
          db
            .select()
            .from(schema.challenges)
            .where(
              or(
                eq(schema.challenges.creatorVisitorId, vid),
                eq(schema.challenges.opponentVisitorId, vid),
              ),
            )
            .orderBy(asc(schema.challenges.createdAt)),
          db
            .select()
            .from(schema.nameReports)
            .where(
              eq(schema.nameReports.reporterHash, await sha256Hex(`user:${user.id}`)),
            )
            .orderBy(asc(schema.nameReports.createdAt)),
          db
            .select()
            .from(schema.contactMessages)
            .where(eq(schema.contactMessages.usernameLower, user.usernameLower))
            .orderBy(asc(schema.contactMessages.createdAt)),
        ]);
      const exportedAt = new Date().toISOString();
      const data = {
        exportedAt,
        account: {
          username: user.username,
          displayName: user.displayName,
          createdAt: user.createdAt.toISOString(),
        },
        results: results.map((row) => ({
          mode: row.mode,
          dateKey: row.dateKey,
          score: row.score,
          total: row.total,
          detail: row.detail,
          createdAt: row.createdAt.toISOString(),
        })),
        passportStamps: stamps.map((row) => ({
          countryCode: row.code3,
          source: row.source,
          createdAt: row.createdAt.toISOString(),
        })),
        badgeUnlocks: badgeUnlocks.map((row) => ({
          badgeId: row.badgeId,
          unlockedAt: row.unlockedAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        })),
        pinnedBadges: badgePins.map((row) => row.badgeId),
        duels: duels.map((row) => {
          const asCreator = row.creatorVisitorId === vid;
          return {
            code: row.code,
            role: asCreator ? "creator" : "opponent",
            total: row.total,
            yourScore: asCreator ? row.creatorScore : row.opponentScore,
            otherPlayerName: asCreator ? row.opponentName : row.creatorName,
            otherPlayerScore: asCreator ? row.opponentScore : row.creatorScore,
            createdAt: row.createdAt.toISOString(),
            completedAt: row.completedAt?.toISOString() ?? null,
          };
        }),
        nameReportsYouSubmitted: reports.map((row) => ({
          reportedUsername: row.targetUsernameLower,
          reportedDisplayName: row.targetDisplayName,
          reason: row.reason,
          details: row.details,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
        })),
        contactMessages: contacts.map((row) => ({
          category: row.category,
          message: row.message,
          replyTo: row.replyTo,
          status: row.status,
          createdAt: row.createdAt.toISOString(),
        })),
      };
      return {
        filename: `geoquest-daily-${user.usernameLower}-data.json`,
        exportedAt,
        json: JSON.stringify(data, null, 2),
      };
    },
  }),

  deleteAccount: defineAction({
    description:
      "Permanently deletes the logged-in account and its progress after password confirmation; duel opponents keep an anonymised Deleted player record so their results stay honest.",
    request: z.object({
      token: sessionToken,
      password: z.string().min(1).max(72),
      confirmation: z.literal("DELETE"),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      const user = await requireSessionUser(ctx, args.token);
      if (!(await verifyPassword(user, args.password))) {
        await recordAttempt(ctx, "delete-account", user.usernameLower, false);
        await sleep(700);
        return { ok: false, message: "Password is incorrect. Your account was not deleted." };
      }
      const db = ctx.db<typeof schema>();
      const vid = user.dataVisitorId;
      // Preserve the opponent's duel history honestly, but remove every link
      // back to the deleted account: a fresh anonymous id per duel and a
      // neutral name. The score stays because it is part of the opponent's
      // own completed game record.
      const duels = await db
        .select()
        .from(schema.challenges)
        .where(
          or(
            eq(schema.challenges.creatorVisitorId, vid),
            eq(schema.challenges.opponentVisitorId, vid),
          ),
        );
      for (const duel of duels) {
        const anonymousId = `deleted-${randomToken().slice(0, 24)}`;
        if (duel.creatorVisitorId === vid && duel.opponentVisitorId === vid) {
          await db.delete(schema.challenges).where(eq(schema.challenges.id, duel.id));
        } else if (duel.creatorVisitorId === vid) {
          await db
            .update(schema.challenges)
            .set({
              creatorVisitorId: anonymousId,
              creatorName: "Deleted player",
              clientEventId: null,
            })
            .where(eq(schema.challenges.id, duel.id));
        } else {
          await db
            .update(schema.challenges)
            .set({
              opponentVisitorId: anonymousId,
              opponentName: "Deleted player",
              clientEventId: null,
            })
            .where(eq(schema.challenges.id, duel.id));
        }
      }
      await db.delete(schema.results).where(eq(schema.results.visitorId, vid));
      await db.delete(schema.stamps).where(eq(schema.stamps.visitorId, vid));
      await db.delete(schema.badgeUnlocks).where(eq(schema.badgeUnlocks.visitorId, vid));
      await db.delete(schema.badgePins).where(eq(schema.badgePins.visitorId, vid));
      await db
        .delete(schema.nameReports)
        .where(
          or(
            eq(schema.nameReports.targetUsernameLower, user.usernameLower),
            eq(schema.nameReports.reporterHash, await sha256Hex(`user:${user.id}`)),
          ),
        );
      await db
        .delete(schema.contactMessages)
        .where(
          or(
            eq(schema.contactMessages.usernameLower, user.usernameLower),
            eq(schema.contactMessages.senderHash, await sha256Hex(`user:${user.id}`)),
          ),
        );
      await db
        .delete(schema.authAttempts)
        .where(
          inArray(schema.authAttempts.keyHash, [
            await sha256Hex(user.usernameLower),
            await sha256Hex(vid.toLowerCase()),
          ]),
        );
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
      await db.delete(schema.users).where(eq(schema.users.id, user.id));
      ctx.invalidateQueries();
      return { ok: true, message: "Your account and progress have been deleted." };
    },
  }),

  reportName: defineAction({
    description:
      "Reports a registered player's public username or display name for moderation review; reports are private and rate-limited.",
    request: z.object({
      visitorId,
      token: sessionToken.optional(),
      username: usernameField,
      reason: z.enum([
        "offensive",
        "impersonation",
        "spam",
        "personal-information",
        "other",
      ]),
      details: z.string().trim().max(500).optional(),
    }),
    response: z.object({
      ok: z.boolean(),
      alreadyReported: z.boolean(),
      message: z.string(),
    }),
    async handler(ctx, args) {
      const reporter = args.token ? await requireSessionUser(ctx, args.token) : null;
      if (reporter && reporter.usernameLower === args.username.toLowerCase()) {
        return {
          ok: false,
          alreadyReported: false,
          message: "You cannot report your own name. You can change your display name in account settings.",
        };
      }
      const db = ctx.db<typeof schema>();
      const targets = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.usernameLower, args.username.toLowerCase()))
        .limit(1);
      const target = targets[0];
      if (!target) {
        return {
          ok: false,
          alreadyReported: false,
          message: "That player could not be found.",
        };
      }
      const reporterHash = await sha256Hex(
        reporter ? `user:${reporter.id}` : `visitor:${args.visitorId}`,
      );
      const recent = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.nameReports)
        .where(
          and(
            eq(schema.nameReports.reporterHash, reporterHash),
            gt(schema.nameReports.createdAt, new Date(Date.now() - 86400000)),
          ),
        );
      if ((recent[0]?.count ?? 0) >= 5) {
        return {
          ok: false,
          alreadyReported: false,
          message: "You have sent several reports today. Please try again tomorrow.",
        };
      }
      const duplicate = await db
        .select({ id: schema.nameReports.id })
        .from(schema.nameReports)
        .where(
          and(
            eq(schema.nameReports.reporterHash, reporterHash),
            eq(schema.nameReports.targetUsernameLower, target.usernameLower),
            eq(schema.nameReports.reason, args.reason),
            gt(schema.nameReports.createdAt, new Date(Date.now() - 7 * 86400000)),
          ),
        )
        .limit(1);
      if (duplicate[0]) {
        return {
          ok: true,
          alreadyReported: true,
          message: "Thanks — you already reported this name for this reason, and it is in the review queue.",
        };
      }
      await db.insert(schema.nameReports).values({
        reporterHash,
        targetUsernameLower: target.usernameLower,
        targetDisplayName: target.displayName,
        reason: args.reason,
        details: args.details?.trim() ?? "",
      });
      return {
        ok: true,
        alreadyReported: false,
        message: "Thanks. The name has been reported privately for review.",
      };
    },
  }),

  submitContactMessage: defineAction({
    description:
      "Stores a contact-form message for the GeoQuest Daily site owner; no public email address is required or invented.",
    request: z.object({
      visitorId,
      token: sessionToken.optional(),
      category: z.enum([
        "general",
        "bug",
        "account",
        "privacy",
        "data-correction",
        "other",
      ]),
      message: z
        .string()
        .trim()
        .min(10, "Please write at least 10 characters so we can understand the issue.")
        .max(2000, "Message must be at most 2,000 characters."),
      replyTo: z.string().trim().max(120).optional(),
      website: z.string().max(200).optional(),
    }),
    response: z.object({ ok: z.boolean(), message: z.string() }),
    async handler(ctx, args) {
      if (args.website && args.website.trim().length > 0) {
        return { ok: false, message: "Something went wrong. Please try again." };
      }
      const sender = args.token ? await requireSessionUser(ctx, args.token) : null;
      const senderHash = await sha256Hex(
        sender ? `user:${sender.id}` : `visitor:${args.visitorId}`,
      );
      const db = ctx.db<typeof schema>();
      const recent = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.contactMessages)
        .where(
          and(
            eq(schema.contactMessages.senderHash, senderHash),
            gt(schema.contactMessages.createdAt, new Date(Date.now() - 86400000)),
          ),
        );
      if ((recent[0]?.count ?? 0) >= 5) {
        return {
          ok: false,
          message: "You have sent several messages today. Please try again tomorrow.",
        };
      }
      await db.insert(schema.contactMessages).values({
        senderHash,
        usernameLower: sender?.usernameLower ?? null,
        category: args.category,
        message: args.message,
        replyTo: args.replyTo?.trim() || null,
      });
      return {
        ok: true,
        message:
          "Message received. It has been stored for the site owner to review. Please do not send your password in a contact message.",
      };
    },
  }),

  getLeaderboard: defineAction({
    description:
      "Returns the leaderboard of registered players only, ranked by GeoQuest Score from real progress, plus the logged-in player's own rank even outside the top list.",
    request: z.object({ token: sessionToken.optional() }),
    response: z.object({
      totalPlayers: z.number(),
      entries: z.array(
        z.object({
          rank: z.number(),
          username: z.string(),
          displayName: z.string(),
          score: z.number(),
          games: z.number(),
          stamps: z.number(),
          badges: z.number(),
          streak: z.number(),
          isMe: z.boolean(),
        }),
      ),
      me: z
        .object({
          rank: z.number(),
          username: z.string(),
          displayName: z.string(),
          score: z.number(),
          games: z.number(),
          stamps: z.number(),
          badges: z.number(),
          streak: z.number(),
          isMe: z.boolean(),
        })
        .nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = args.token ? await sessionUser(ctx, args.token) : null;
      const allUsers = await db.select().from(schema.users);
      if (allUsers.length === 0) return { totalPlayers: 0, entries: [], me: null };
      const vids = allUsers.map((u) => u.dataVisitorId);
      // GeoQuest Score, defined in the UI: Daily points as-is; quizzes,
      // Higher or Lower and Border Chain 10 pts per correct/link (capped at
      // 30 per game); duels 20 pts per correct; Daily Trio 30 pts per
      // challenge; Time Attack 5 pts per correct; Map Pin points ÷ 10.
      const scoreRows = await db
        .select({
          visitorId: schema.results.visitorId,
          games: sql<number>`count(*)::int`,
          score: sql<number>`coalesce(sum(case ${schema.results.mode}
            when 'daily' then ${schema.results.score}
            when 'mappin' then round(${schema.results.score} / 10.0)
            when 'challenge' then ${schema.results.score} * 20
            when 'trio' then ${schema.results.score} * 30
            when 'timeattack' then ${schema.results.score} * 5
            when 'higherlower' then least(${schema.results.score}, 30) * 10
            when 'borderchain' then least(${schema.results.score}, 30) * 10
            else ${schema.results.score} * 10 end), 0)::int`,
        })
        .from(schema.results)
        .where(inArray(schema.results.visitorId, vids))
        .groupBy(schema.results.visitorId);
      const stampRows = await db
        .select({
          visitorId: schema.stamps.visitorId,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.stamps)
        .where(inArray(schema.stamps.visitorId, vids))
        .groupBy(schema.stamps.visitorId);
      const badgeRows = await db
        .select({
          visitorId: schema.badgeUnlocks.visitorId,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.badgeUnlocks)
        .where(inArray(schema.badgeUnlocks.visitorId, vids))
        .groupBy(schema.badgeUnlocks.visitorId);
      const dailyRows = await db
        .select({
          visitorId: schema.results.visitorId,
          dateKey: schema.results.dateKey,
        })
        .from(schema.results)
        .where(
          and(
            inArray(schema.results.visitorId, vids),
            eq(schema.results.mode, "daily"),
          ),
        );
      const scoreByVid = new Map(scoreRows.map((r) => [r.visitorId, r]));
      const stampsByVid = new Map(stampRows.map((r) => [r.visitorId, r.count]));
      const badgesByVid = new Map(badgeRows.map((r) => [r.visitorId, r.count]));
      const dailyByVid = new Map<string, string[]>();
      for (const row of dailyRows) {
        const list = dailyByVid.get(row.visitorId) ?? [];
        list.push(row.dateKey);
        dailyByVid.set(row.visitorId, list);
      }
      const today = todayKey();
      const ranked = allUsers
        .map((user) => ({
          user,
          score: Math.round(scoreByVid.get(user.dataVisitorId)?.score ?? 0),
          games: scoreByVid.get(user.dataVisitorId)?.games ?? 0,
          stamps: stampsByVid.get(user.dataVisitorId) ?? 0,
          badges: badgesByVid.get(user.dataVisitorId) ?? 0,
          streak: currentStreak(dailyByVid.get(user.dataVisitorId) ?? [], today),
        }))
        .sort(
          (a, b) =>
            b.score - a.score ||
            b.stamps - a.stamps ||
            b.badges - a.badges ||
            a.user.createdAt.getTime() - b.user.createdAt.getTime(),
        )
        .map((entry, index) => ({
          rank: index + 1,
          username: entry.user.username,
          displayName: entry.user.displayName,
          score: entry.score,
          games: entry.games,
          stamps: entry.stamps,
          badges: entry.badges,
          streak: entry.streak,
          isMe: me !== null && entry.user.id === me.id,
        }));
      return {
        totalPlayers: ranked.length,
        entries: ranked.slice(0, 50),
        me: ranked.find((entry) => entry.isMe) ?? null,
      };
    },
  }),
} satisfies ActionsModule;
