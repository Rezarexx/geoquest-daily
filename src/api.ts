/**
 * GeoQuest Daily API client for the GitHub Pages build.
 *
 * GitHub Pages is static hosting, so every game/account operation goes to the
 * Supabase Edge Function in supabase/functions/geoquest-api. The anon key is a
 * public browser key (it only identifies the Supabase project to the gateway);
 * it is NOT a service-role key and grants no direct table access — RLS denies
 * anon/authenticated table access and the Edge Function validates every
 * action server-side. Never put a service-role key or database password in a
 * VITE_* variable: Vite embeds them in the public bundle.
 */

export interface AccountData {
  username: string;
  displayName: string;
  dataVisitorId: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  displayName: string;
  score: number;
  games: number;
  stamps: number;
  badges: number;
  streak: number;
  isMe: boolean;
}

export interface LeaderboardData {
  totalPlayers: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

type ModeCounts = Record<
  | "daily"
  | "flag"
  | "capital"
  | "outline"
  | "higherlower"
  | "timeattack"
  | "challenge"
  | "mappin"
  | "borderchain"
  | "currency"
  | "language"
  | "trio",
  number
>;

export interface StateData {
  dailyHistory: Array<{ dateKey: string; score: number; total: number; detail: string }>;
  best: Record<
    | "flag"
    | "capital"
    | "outline"
    | "higherlower"
    | "timeattack"
    | "challenge"
    | "mappin"
    | "borderchain"
    | "currency"
    | "language"
    | "trio",
    number | null
  >;
  gamesPlayed: number;
  trioToday: { dateKey: string; score: number; total: number } | null;
  recent: Array<{
    mode: string;
    dateKey: string;
    score: number;
    total: number;
    detail: string;
    createdAt: string;
  }>;
  stamps: Array<{ code3: string; source: string; createdAt: string }>;
  stats: {
    dailyWins: number;
    trioPerfect: number;
    challengeWins: number;
    challengePlayed: number;
    gamesByMode: ModeCounts;
    modeTotals: ModeCounts;
  };
  badgeUnlocks: Array<{
    badgeId: string;
    unlockedAt: string | null;
    celebrated: boolean;
  }>;
  pinnedBadges: string[];
  myChallenges: Array<{
    code: string;
    role: "creator" | "opponent";
    creatorName: string;
    creatorScore: number;
    opponentName: string | null;
    opponentScore: number | null;
    total: number;
    createdAt: string;
  }>;
}

export type ApiResponse<T, K> = K extends "getState"
  ? StateData
  : K extends "getLeaderboard"
    ? LeaderboardData
    : K extends "me"
      ? { account: AccountData | null }
      : any;

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(
  /\/$/,
  "",
);
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const apiUrl =
  (import.meta.env.VITE_GEOQUEST_API_URL as string | undefined) ||
  (supabaseUrl ? `${supabaseUrl}/functions/v1/geoquest-api` : "");

export const backendConfigured = Boolean(apiUrl && supabaseAnonKey);

async function callAction(action: string, args: unknown): Promise<any> {
  if (!backendConfigured) {
    throw new Error(
      "The GeoQuest backend is not configured yet. The site owner needs to set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README) — accounts and saved progress stay disabled until then.",
    );
  }
  let response: Response;
  try {
    response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnonKey as string,
        Authorization: `Bearer ${supabaseAnonKey}`,
      },
      body: JSON.stringify({ action, args: args ?? {} }),
    });
  } catch {
    throw new Error("Could not reach the GeoQuest server — check your connection and try again.");
  }
  const payload = (await response.json().catch(() => null)) as
    | { ok: true; data: unknown }
    | { ok: false; error: string }
    | null;
  if (!response.ok || !payload || payload.ok !== true) {
    throw new Error(
      payload && payload.ok === false
        ? payload.error
        : "The GeoQuest server returned an unexpected response. Please try again.",
    );
  }
  return payload.data;
}

interface Api {
  getState(args: { visitorId: string }): Promise<StateData>;
  me(args: { token: string }): Promise<{ account: AccountData | null }>;
  getLeaderboard(args?: { token?: string }): Promise<LeaderboardData>;
  changePassword(args: any): Promise<any>;
  createChallenge(args: any): Promise<any>;
  deleteAccount(args: any): Promise<any>;
  exportAccountData(args: any): Promise<any>;
  getAuthForm(args: any): Promise<any>;
  getChallenge(args: any): Promise<any>;
  login(args: any): Promise<any>;
  logout(args: any): Promise<any>;
  logoutAllSessions(args: any): Promise<any>;
  markBadgesCelebrated(args: any): Promise<any>;
  mergeGuestProgress(args: any): Promise<any>;
  recordResult(args: any): Promise<any>;
  register(args: any): Promise<any>;
  reportName(args: any): Promise<any>;
  setPinnedBadges(args: any): Promise<any>;
  submitChallenge(args: any): Promise<any>;
  submitContactMessage(args: any): Promise<any>;
  syncBadges(args: any): Promise<any>;
  updateDisplayName(args: any): Promise<any>;
}

export const api: Api = new Proxy({} as Api, {
  get: (_target, prop) => {
    if (typeof prop !== "string") return undefined;
    return (args?: unknown) => callAction(prop, args);
  },
});
