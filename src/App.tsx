import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpDown,
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Check,
  Coins,
  Compass,
  Flag as FlagIcon,
  Flame,
  Gamepad2,
  Home,
  Landmark,
  Languages,
  Lock,
  LogIn,
  MapPin,
  Play,
  Route,
  Shapes,
  Stamp,
  Swords,
  Timer,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { WORLD_PATH } from "./data/outlines";
import {
  dailyNumber,
  fmtCountdown,
  rotateGuestId,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
  msUntilNextUtcMidnight,
  streaks,
  utcDateKey,
  visitorId,
  type QuizMode,
} from "./lib/game";
import { Daily } from "./components/Daily";
import { Quiz } from "./components/Quiz";
import { HigherLower } from "./components/HigherLower";
import { Explorer } from "./components/Explorer";
import { Challenge } from "./components/Challenge";
import { TimeAttack } from "./components/TimeAttack";
import { Passport } from "./components/Passport";
import { MapPin as MapPinGame } from "./components/MapPin";
import { BorderChain } from "./components/BorderChain";
import { CountryOfDayCard, DailyTrio } from "./components/DailyExtras";
import { AdSlot, SectionTitle } from "./components/ui";
import {
  computeBadges,
  nextBadge,
  type Badge,
  type BadgeStats,
} from "./lib/passport";
import {
  BadgeDetail,
  BadgeToast,
  NextBadgeCard,
  PinnedBadges,
} from "./components/Badges";
import {
  AccountModal,
  AuthModal,
  Avatar,
  IdentityBanner,
  MergePrompt,
  type Account,
  type AuthSuccess,
} from "./components/Auth";
import { Leaderboard, LeaderboardPreview } from "./components/Leaderboard";
import { InfoPage, type InfoView, type PublicNavTarget } from "./components/PublicPages";

type View =
  | "home"
  | "daily"
  | "play"
  | "passport"
  | "countries"
  | "records"
  | "leaderboard"
  | QuizMode
  | "higherlower"
  | "challenge"
  | "timeattack"
  | "mappin"
  | "borderchain"
  | "trio"
  | InfoView;

type State = ApiResponse<typeof api, "getState">;

type ModeView =
  | QuizMode
  | "higherlower"
  | "challenge"
  | "timeattack"
  | "mappin"
  | "borderchain"
  | "trio";

const MODE_CARDS: Array<{
  view: ModeView;
  title: string;
  blurb: string;
  icon: typeof FlagIcon;
  guestAllowed: boolean;
  bestKey: ModeView;
  bestLabel: (best: number) => string;
}> = [
  {
    view: "flag",
    title: "Flag Quiz",
    blurb: "10 flags from around the world. How many can you name?",
    icon: FlagIcon,
    guestAllowed: true,
    bestKey: "flag",
    bestLabel: (b) => `Best ${b}/10`,
  },
  {
    view: "capital",
    title: "Capital Quiz",
    blurb: "From Reykjavík to Wellington — do you know the capitals?",
    icon: Landmark,
    guestAllowed: true,
    bestKey: "capital",
    bestLabel: (b) => `Best ${b}/10`,
  },
  {
    view: "outline",
    title: "Outline Quiz",
    blurb: "No labels, no neighbours. Just the shape of a country.",
    icon: Shapes,
    guestAllowed: false,
    bestKey: "outline",
    bestLabel: (b) => `Best ${b}/10`,
  },
  {
    view: "mappin",
    title: "World Map Pin",
    blurb: "Tap the world map where the country is. The closer your pin, the more points.",
    icon: MapPin,
    guestAllowed: false,
    bestKey: "mappin",
    bestLabel: (b) => `Best ${b.toLocaleString("en-US")} pts`,
  },
  {
    view: "borderchain",
    title: "Border Chain",
    blurb: "Hop from neighbour to neighbour across land borders. How long can you chain?",
    icon: Route,
    guestAllowed: false,
    bestKey: "borderchain",
    bestLabel: (b) => `Best chain ${b}`,
  },
  {
    view: "currency",
    title: "Currency Quiz",
    blurb: "Dollars, dinars, dong and dram — what do they pay with in each country?",
    icon: Coins,
    guestAllowed: false,
    bestKey: "currency",
    bestLabel: (b) => `Best ${b}/10`,
  },
  {
    view: "language",
    title: "Language Quiz",
    blurb: "Which language is official where? Ten countries, ten tongues.",
    icon: Languages,
    guestAllowed: false,
    bestKey: "language",
    bestLabel: (b) => `Best ${b}/10`,
  },
  {
    view: "trio",
    title: "Daily Trio",
    blurb: "Three quick challenges — flag, capital, higher-or-lower — same for everyone today.",
    icon: CalendarCheck,
    guestAllowed: false,
    bestKey: "trio",
    bestLabel: (b) => `Best ${b}/3`,
  },
  {
    view: "higherlower",
    title: "Higher or Lower",
    blurb: "Population or land area — one wrong call ends your streak.",
    icon: ArrowUpDown,
    guestAllowed: true,
    bestKey: "higherlower",
    bestLabel: (b) => `Best streak ${b}`,
  },
  {
    view: "challenge",
    title: "Challenge a Friend",
    blurb: "Play 5 mixed questions, send the code, and duel a friend on the same set.",
    icon: Swords,
    guestAllowed: false,
    bestKey: "challenge",
    bestLabel: (b) => `Best duel ${b}/5`,
  },
  {
    view: "timeattack",
    title: "Time Attack",
    blurb: "60 seconds of flags, capitals, outlines and higher-or-lower. Go fast!",
    icon: Zap,
    guestAllowed: false,
    bestKey: "timeattack",
    bestLabel: (b) => `Best ${b} correct`,
  },
];

function dailyLocalStatus(vid: string, dateKey: string): "new" | "playing" | "done" {
  try {
    const raw =
      safeStorageGet(`gq-daily-${vid}-${dateKey}`) ??
      safeStorageGet(`gq-daily-${dateKey}`);
    if (!raw) return "new";
    const parsed = JSON.parse(raw) as { guesses?: string[]; status?: string };
    if (parsed.status === "won" || parsed.status === "lost") return "done";
    return (parsed.guesses?.length ?? 0) > 0 ? "playing" : "new";
  } catch {
    return "new";
  }
}

const KNOWN_VIEWS = new Set<string>([
  "home",
  "daily",
  "play",
  "passport",
  "countries",
  "records",
  "leaderboard",
  "flag",
  "capital",
  "outline",
  "currency",
  "language",
  "higherlower",
  "challenge",
  "timeattack",
  "mappin",
  "borderchain",
  "trio",
  "about",
  "how-to-play",
  "faq",
  "privacy",
  "terms",
  "contact",
  "sources",
  "not-found",
]);

function viewFromHash(): View {
  try {
    const raw = window.location.hash.replace(/^#\/?/, "").trim();
    if (!raw) return "home";
    return KNOWN_VIEWS.has(raw) ? (raw as View) : "not-found";
  } catch {
    return "home";
  }
}

const INFO_VIEWS = new Set<View>([
  "about",
  "how-to-play",
  "faq",
  "privacy",
  "terms",
  "contact",
  "sources",
  "not-found",
]);

export function App() {
  const [view, setView] = useState<View>(() => viewFromHash());
  const [guestId, setGuestId] = useState(() => visitorId());
  const [token, setToken] = useState(() => safeStorageGet("gq-session-token") ?? "");
  const [localAccount, setLocalAccount] = useState<Account | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register" | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [mergePrompt, setMergePrompt] = useState<{
    guestId: string;
    games: number;
    stamps: number;
  } | null>(null);
  const [mergeWorking, setMergeWorking] = useState(false);
  const [mergeError, setMergeError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  function go(next: View) {
    setView(next);
    try {
      const hash = `#/${next}`;
      if (window.location.hash !== hash) {
        window.history.replaceState(null, "", hash);
      }
    } catch {
      // Hash routing is an enhancement; in-app navigation still works.
    }
  }

  useEffect(() => {
    const onHashChange = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Restore a saved login session after reload before showing any records,
  // so guest and account progress never mix on screen.
  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.me({ token }),
    enabled: token.length > 0,
  });
  const account: Account | null = localAccount ?? me.data?.account ?? null;
  const authPending = token.length > 0 && !account && me.isPending;
  const vid = account?.dataVisitorId ?? guestId;

  useEffect(() => {
    if (!token || me.isPending || me.isError) return;
    if (me.data?.account) {
      setLocalAccount(me.data.account);
      safeStorageSet("gq-account-name", me.data.account.displayName);
    } else {
      // Session expired or was ended elsewhere: back to guest.
      setToken("");
      setLocalAccount(null);
      safeStorageRemove("gq-session-token");
      safeStorageRemove("gq-account-name");
    }
  }, [token, me.isPending, me.isError, me.data]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(""), 8000);
    return () => window.clearTimeout(t);
  }, [notice]);
  const [todayKey, setTodayKey] = useState(() => utcDateKey());
  const [countdown, setCountdown] = useState(() => msUntilNextUtcMidnight());

  useEffect(() => {
    const tick = () => {
      setCountdown(msUntilNextUtcMidnight());
      setTodayKey((current) => {
        const next = utcDateKey();
        return current === next ? current : next;
      });
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  const state = useQuery({
    queryKey: ["state", vid],
    queryFn: () => api.getState({ visitorId: vid }),
  });
  const data: State | undefined = state.data;
  const streakInfo = useMemo(
    () => streaks(data?.dailyHistory ?? [], todayKey),
    [data, todayKey],
  );
  const todayRecord = data?.dailyHistory.find((h) => h.dateKey === todayKey);
  const dailyStatus = todayRecord ? "done" : dailyLocalStatus(vid, todayKey);
  const stampSet = useMemo(
    () => new Set((data?.stamps ?? []).map((s) => s.code3)),
    [data],
  );
  const badgeStats: BadgeStats = useMemo(
    () => ({
      gamesPlayed: data?.gamesPlayed ?? 0,
      dailyWins: data?.stats.dailyWins ?? 0,
      dailyPlayed: data?.dailyHistory.length ?? 0,
      dailyPerfect: (data?.dailyHistory ?? []).filter((h) => h.score >= 100).length,
      bestDailyStreak: streakInfo.best,
      bestFlag: data?.best.flag ?? null,
      bestCapital: data?.best.capital ?? null,
      bestOutline: data?.best.outline ?? null,
      bestHigherLower: data?.best.higherlower ?? null,
      bestTimeAttack: data?.best.timeattack ?? null,
      bestChallenge: data?.best.challenge ?? null,
      bestMapPin: data?.best.mappin ?? null,
      bestBorderChain: data?.best.borderchain ?? null,
      bestCurrency: data?.best.currency ?? null,
      bestLanguage: data?.best.language ?? null,
      trioPerfect: data?.stats.trioPerfect ?? 0,
      trioPlayed: data?.stats.gamesByMode.trio ?? 0,
      challengeWins: data?.stats.challengeWins ?? 0,
      challengePlayed: data?.stats.challengePlayed ?? 0,
      totalCorrect: data
        ? Object.entries(data.stats.modeTotals)
            .filter(([mode]) => mode !== "daily" && mode !== "mappin")
            .reduce((sum, [, total]) => sum + total, 0)
        : 0,
      gamesByMode: data?.stats.gamesByMode ?? {
        daily: 0,
        flag: 0,
        capital: 0,
        outline: 0,
        higherlower: 0,
        timeattack: 0,
        challenge: 0,
        mappin: 0,
        borderchain: 0,
        currency: 0,
        language: 0,
        trio: 0,
      },
      stampCodes: stampSet,
    }),
    [data, streakInfo.best, stampSet],
  );
  const badges = useMemo(() => computeBadges(badgeStats), [badgeStats]);
  const badgesUnlocked = badges.filter((b) => b.unlocked).length;

  const queryClient = useQueryClient();
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);
  const [pinNotice, setPinNotice] = useState("");
  const [toastBadgeIds, setToastBadgeIds] = useState<string[]>([]);
  const syncAttemptRef = useRef("");
  const celebrateAttemptRef = useRef("");

  const unlockByBadgeId = useMemo(
    () => new Map((data?.badgeUnlocks ?? []).map((u) => [u.badgeId, u])),
    [data],
  );
  const pinnedIds = data?.pinnedBadges ?? [];
  const pinnedBadges = pinnedIds
    .map((id) => badges.find((b) => b.id === id))
    .filter((b): b is Badge => Boolean(b));
  const upcomingBadge = useMemo(() => nextBadge(badges), [badges]);
  const selectedBadge = selectedBadgeId
    ? (badges.find((b) => b.id === selectedBadgeId) ?? null)
    : null;

  const syncBadges = useMutation({
    mutationFn: (badgeIds: string[]) => api.syncBadges({ visitorId: vid, badgeIds }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["state", vid] });
    },
    onError: () => {
      // Retry on the next state refresh rather than spinning in a loop.
      window.setTimeout(() => {
        syncAttemptRef.current = "";
        void queryClient.invalidateQueries({ queryKey: ["state", vid] });
      }, 5000);
    },
  });
  const syncBadgesMutate = syncBadges.mutate;

  // Record newly unlocked badges server-side (unlock date + one celebration).
  // Badges earned from older progress are backfilled silently by the server.
  const unlockedBadgeIds = badges.filter((b) => b.unlocked).map((b) => b.id);
  const missingUnlockIds = data
    ? unlockedBadgeIds.filter((id) => !unlockByBadgeId.has(id))
    : [];
  const missingKey = missingUnlockIds.join(",");
  useEffect(() => {
    if (!data || missingUnlockIds.length === 0) return;
    const key = `${vid}:${missingKey}`;
    if (syncAttemptRef.current === key) return;
    syncAttemptRef.current = key;
    syncBadgesMutate(unlockedBadgeIds);
    // unlockedBadgeIds/missingUnlockIds derive from badges+data; missingKey
    // captures the change that matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, missingKey, vid, syncBadgesMutate]);

  const markCelebrated = useMutation({
    mutationFn: (badgeIds: string[]) =>
      api.markBadgesCelebrated({ visitorId: vid, badgeIds }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["state", vid] });
    },
    onError: () => {
      celebrateAttemptRef.current = "";
    },
  });
  const markCelebratedMutate = markCelebrated.mutate;

  // Celebrate each fresh unlock exactly once, wherever the player is
  // (including right after finishing any game mode).
  const uncelebratedIds = (account ? (data?.badgeUnlocks ?? []) : [])
    .filter((u) => !u.celebrated)
    .map((u) => u.badgeId)
    .filter((id) => badges.some((b) => b.id === id && b.unlocked));
  const uncelebratedKey = uncelebratedIds.join(",");
  useEffect(() => {
    if (uncelebratedIds.length === 0) return;
    const key = `${vid}:${uncelebratedKey}`;
    if (celebrateAttemptRef.current === key) return;
    celebrateAttemptRef.current = key;
    setToastBadgeIds((current) => [...new Set([...current, ...uncelebratedIds])]);
    markCelebratedMutate(uncelebratedIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uncelebratedKey, vid, markCelebratedMutate]);

  useEffect(() => {
    if (toastBadgeIds.length === 0) return;
    const t = window.setTimeout(() => setToastBadgeIds([]), 12000);
    return () => window.clearTimeout(t);
  }, [toastBadgeIds]);

  const setPins = useMutation({
    mutationFn: (badgeIds: string[]) =>
      api.setPinnedBadges({ visitorId: vid, badgeIds, token: token || undefined }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["state", vid] });
    },
    onError: (error) => {
      setPinNotice(
        error instanceof Error
          ? `Pins could not be saved: ${error.message}`
          : "Pins could not be saved — check your connection and try again.",
      );
      void queryClient.invalidateQueries({ queryKey: ["state", vid] });
    },
  });

  function togglePin(badge: Badge) {
    const isPinned = pinnedIds.includes(badge.id);
    if (!isPinned && pinnedIds.length >= 3) {
      setPinNotice(
        "You can pin up to 3 favourite badges — unpin one first to pin this badge.",
      );
      return;
    }
    setPinNotice("");
    const nextPins = isPinned
      ? pinnedIds.filter((id) => id !== badge.id)
      : [...pinnedIds, badge.id];
    // Optimistic update so the pin responds instantly on the phone.
    queryClient.setQueryData<State>(["state", vid], (old) =>
      old ? { ...old, pinnedBadges: nextPins } : old,
    );
    setPins.mutate(nextPins);
  }

  function openBadge(badge: Badge) {
    setPinNotice("");
    setSelectedBadgeId(badge.id);
  }

  function handleAuthSuccess(result: AuthSuccess) {
    setToken(result.token);
    safeStorageSet("gq-session-token", result.token);
    setLocalAccount(result.account);
    safeStorageSet("gq-account-name", result.account.displayName);
    if (!safeStorageGet("gq-player-name")) {
      safeStorageSet("gq-player-name", result.account.displayName);
    }
    setAuthMode(null);
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    if (result.registered) {
      // Registration claimed the guest progress; the next guest on this
      // browser starts clean and separate from the account.
      setGuestId(rotateGuestId());
      setNotice(
        result.claimedGames > 0
          ? `Welcome, ${result.account.displayName}! Your guest progress (${result.claimedGames} game${result.claimedGames === 1 ? "" : "s"}) is now on your account and you are on the leaderboard.`
          : `Welcome, ${result.account.displayName}! Play a game to earn your first leaderboard points.`,
      );
    } else if (result.guestGames > 0 && !result.guestBelongsToAnotherAccount) {
      setMergeError("");
      setMergePrompt({
        guestId,
        games: result.guestGames,
        stamps: result.guestStamps,
      });
      setNotice(`Welcome back, ${result.account.displayName}!`);
    } else {
      setGuestId(rotateGuestId());
      setNotice(`Welcome back, ${result.account.displayName}!`);
    }
  }

  async function handleMerge() {
    if (!mergePrompt || mergeWorking) return;
    setMergeWorking(true);
    setMergeError("");
    try {
      const merged = await api.mergeGuestProgress({
        token,
        visitorId: mergePrompt.guestId,
      });
      setMergePrompt(null);
      setGuestId(rotateGuestId());
      setNotice(
        `Guest progress moved into your account: ${merged.games} game${merged.games === 1 ? "" : "s"}${merged.stamps > 0 ? ` and ${merged.stamps} new stamp${merged.stamps === 1 ? "" : "s"}` : ""}.`,
      );
      void queryClient.invalidateQueries({ queryKey: ["state"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    } catch (error) {
      setMergeError(
        error instanceof Error
          ? error.message
          : "The progress could not be moved — check your connection and try again.",
      );
    } finally {
      setMergeWorking(false);
    }
  }

  function handleAccountChange(next: Account) {
    setLocalAccount(next);
    safeStorageSet("gq-account-name", next.displayName);
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["me"] });
  }

  function clearAccountBrowserData(accountVid: string) {
    safeStorageRemove("gq-session-token");
    safeStorageRemove("gq-account-name");
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (
          key &&
          (key.startsWith(`gq-daily-${accountVid}-`) ||
            key.startsWith(`gq-trio-${accountVid}-`))
        ) {
          keys.push(key);
        }
      }
      keys.forEach((key) => safeStorageRemove(key));
    } catch {
      // Storage unavailable — server-side deletion still stands.
    }
  }

  function handleSignedOutEverywhere() {
    if (account) clearAccountBrowserData(account.dataVisitorId);
    setToken("");
    setLocalAccount(null);
    setAccountOpen(false);
    go("home");
    setNotice("Signed out everywhere. You are now playing as Guest.");
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["state"] });
  }

  function handleAccountDeleted() {
    if (account) clearAccountBrowserData(account.dataVisitorId);
    setToken("");
    setLocalAccount(null);
    setAccountOpen(false);
    go("home");
    setNotice(
      "Your account and progress have been permanently deleted. You are now playing as Guest.",
    );
    void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    void queryClient.invalidateQueries({ queryKey: ["state"] });
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await api.logout({ token });
    } catch {
      // Even if the server call fails, this browser returns to guest.
    } finally {
      setLoggingOut(false);
      setToken("");
      setLocalAccount(null);
      safeStorageRemove("gq-session-token");
      safeStorageRemove("gq-account-name");
      setAccountOpen(false);
      go("home");
      setNotice("Logged out. You are now playing as Guest.");
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    }
  }

  const navItems: Array<{ view: View; label: string; icon: typeof Home }> = [
    { view: "home", label: "Home", icon: Home },
    { view: "daily", label: "Daily", icon: CalendarDays },
    { view: "play", label: "Play", icon: Gamepad2 },
    { view: "passport", label: "Passport", icon: Stamp },
    { view: "countries", label: "Countries", icon: BookOpen },
    { view: "records", label: "Records", icon: BarChart3 },
    { view: "leaderboard", label: "Ranks", icon: Trophy },
  ];
  const activeNav: View =
    view === "flag" ||
    view === "capital" ||
    view === "outline" ||
    view === "currency" ||
    view === "language" ||
    view === "higherlower" ||
    view === "challenge" ||
    view === "timeattack" ||
    view === "mappin" ||
    view === "borderchain" ||
    view === "trio"
      ? "play"
      : view;

  if (authPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 text-[var(--text)]">
        <p role="status" className="text-center font-black">
          <Compass size={36} className="mx-auto text-[var(--accent)]" aria-hidden />
          <span className="mt-3 block">Loading your GeoQuest…</span>
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-[var(--accent)] focus:px-4 focus:py-2 focus:font-black focus:text-[var(--on-accent)]"
      >
        Skip to main content
      </a>

      {/* Top navigation */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/92 pt-safe backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2.5">
          <button
            type="button"
            onClick={() => go("home")}
            aria-label="GeoQuest Daily home"
            className="flex items-center gap-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--on-accent)]">
              <Compass size={21} aria-hidden />
            </span>
            <span className="text-lg font-black tracking-tight">
              GeoQuest <span className="text-[var(--accent)]">Daily</span>
            </span>
          </button>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <button
                key={item.view}
                type="button"
                aria-current={activeNav === item.view ? "page" : undefined}
                onClick={() => go(item.view)}
                className={`rounded-full px-2 py-2 text-sm font-bold whitespace-nowrap transition lg:px-3 ${
                  activeNav === item.view
                    ? "bg-[var(--navy)] text-white dark:text-[#0b2a4a]"
                    : "text-[var(--dim)] hover:text-[var(--text)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold ring-1 ring-[var(--border)] md:ml-2">
            <Flame size={17} className="text-[var(--accent)]" aria-hidden />
            {streakInfo.current}
            <span className="sr-only">day streak</span>
          </span>
          {account ? (
            <button
              type="button"
              onClick={() => setAccountOpen(true)}
              aria-label={`Account: ${account.displayName} (@${account.username})`}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] py-1 pr-3 pl-1 font-black ring-1 ring-[var(--border)] transition hover:ring-[var(--accent)]"
            >
              <Avatar name={account.displayName} size={30} />
              <span className="hidden max-w-28 truncate sm:block">
                {account.displayName}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthMode("login")}
              aria-label="Log in or create an account. You are playing as Guest."
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-2 font-black whitespace-nowrap text-[var(--on-accent)] transition hover:brightness-110"
            >
              <LogIn size={17} aria-hidden />
              <span className="hidden lg:inline">Guest · </span>Log in
            </button>
          )}
        </div>
      </header>

      <main id="main-content" className="mx-auto w-full max-w-5xl px-4 pt-5 pb-28 md:pb-10">
        {notice && (
          <p
            role="status"
            className="gq-pop mb-4 rounded-[var(--radius)] bg-[var(--teal)]/12 px-4 py-3 font-semibold ring-1 ring-[var(--teal)]"
          >
            {notice}
          </p>
        )}
        {token && me.isError && !account && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--red)]/10 px-4 py-3 ring-1 ring-[var(--red)]"
          >
            <p className="min-w-0 flex-1 font-semibold">
              Your saved login could not be restored. You are playing as Guest until
              this reconnects — your account progress is safe.
            </p>
            <button
              type="button"
              onClick={() => void me.refetch()}
              className="rounded-full bg-[var(--accent)] px-4 py-2 font-black text-[var(--on-accent)]"
            >
              Retry
            </button>
          </div>
        )}
        {state.isError && (
          <div
            role="alert"
            className="mb-4 flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--red)]/10 px-4 py-3 ring-1 ring-[var(--red)]"
          >
            <p className="min-w-0 flex-1 font-semibold">
              Your saved records could not be loaded. Games still work, but streaks and
              stamps may look empty until this reconnects.
            </p>
            <button
              type="button"
              onClick={() => void state.refetch()}
              className="rounded-full bg-[var(--accent)] px-4 py-2 font-black text-[var(--on-accent)]"
            >
              Retry
            </button>
          </div>
        )}
        {view === "home" && (
          <HomeView
            dateKey={todayKey}
            dailyStatus={dailyStatus}
            todayScore={todayRecord?.score}
            streak={streakInfo.current}
            countdown={countdown}
            best={data?.best}
            gamesPlayed={data?.gamesPlayed ?? 0}
            stampCount={stampSet.size}
            badgesUnlocked={badgesUnlocked}
            badgesTotal={badges.length}
            trioToday={data?.trioToday ?? null}
            pinnedBadges={pinnedBadges}
            upcomingBadge={upcomingBadge}
            onOpenBadge={openBadge}
            account={account}
            token={token}
            onAuth={setAuthMode}
            go={go}
          />
        )}
        {view === "daily" && (
          <Daily
            key={`${todayKey}-${vid}`}
            dateKey={todayKey}
            todayRecord={todayRecord ?? null}
            visitorId={vid}
            streak={streakInfo.current}
            stamps={stampSet}
            onPlayModes={() => go("play")}
          />
        )}
        {view === "play" && (
          <div className="mx-auto w-full max-w-3xl">
            <h1 className="text-3xl font-black tracking-tight">Game Modes</h1>
            <p className="mt-1 text-[var(--dim)]">
              Eleven ways to test your geography.{" "}
              {account
                ? `Results count for @${account.username} on the leaderboard.`
                : "As a guest you can play Mystery Country, Flag Quiz, Capital Quiz and Higher or Lower. Create a free account to unlock every mode and appear on the leaderboard."}{" "}
              Correct answers collect passport stamps.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MODE_CARDS.map((card) => (
                <ModeCard
                  key={card.view}
                  card={card}
                  best={data?.best[card.bestKey] ?? null}
                  locked={!account && !card.guestAllowed}
                  onClick={() =>
                    !account && !card.guestAllowed
                      ? setAuthMode("register")
                      : go(card.view)
                  }
                />
              ))}
            </div>
            <div className="mt-6">
              <AdSlot />
            </div>
          </div>
        )}
        {!account &&
          (view === "outline" ||
            view === "currency" ||
            view === "language" ||
            view === "challenge" ||
            view === "timeattack" ||
            view === "mappin" ||
            view === "borderchain" ||
            view === "trio") && (
            <LockedMode
              title={
                MODE_CARDS.find((card) => card.view === view)?.title ?? "This mode"
              }
              onAuth={setAuthMode}
              onPlayBasic={() => go("play")}
            />
          )}
        {((view === "flag" || view === "capital") ||
          (account &&
            (view === "outline" || view === "currency" || view === "language"))) && (
          <Quiz
            mode={view}
            visitorId={vid}
            best={data?.best[view] ?? null}
            stamps={stampSet}
            onExit={() => go("play")}
          />
        )}
        {view === "higherlower" && (
          <HigherLower
            visitorId={vid}
            best={data?.best.higherlower ?? null}
            stamps={stampSet}
            onExit={() => go("play")}
          />
        )}
        {account && view === "challenge" && (
          <Challenge
            visitorId={vid}
            stamps={stampSet}
            myChallenges={data?.myChallenges ?? []}
            onExit={() => go("play")}
          />
        )}
        {account && view === "timeattack" && (
          <TimeAttack
            visitorId={vid}
            best={data?.best.timeattack ?? null}
            stamps={stampSet}
            onExit={() => go("play")}
          />
        )}
        {account && view === "mappin" && (
          <MapPinGame
            visitorId={vid}
            best={data?.best.mappin ?? null}
            stamps={stampSet}
            onExit={() => go("play")}
          />
        )}
        {account && view === "borderchain" && (
          <BorderChain
            visitorId={vid}
            best={data?.best.borderchain ?? null}
            stamps={stampSet}
            onExit={() => go("play")}
          />
        )}
        {account && view === "trio" && (
          <DailyTrio
            key={`${todayKey}-${vid}`}
            dateKey={todayKey}
            visitorId={vid}
            stamps={stampSet}
            trioToday={data?.trioToday ?? null}
            onExit={() => go("play")}
          />
        )}
        {view === "passport" && !account && (
          <div className="mx-auto w-full max-w-3xl">
            <IdentityBanner
              account={account}
              onAuth={setAuthMode}
              onLeaderboard={() => go("leaderboard")}
            />
            <div className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-6 py-10 text-center ring-1 ring-[var(--border)]">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)] ring-1 ring-[var(--border)]">
                <Lock size={30} aria-hidden />
              </span>
              <h1 className="mt-4 text-2xl font-black">
                Passport &amp; Badges are for registered players
              </h1>
              <p className="mx-auto mt-2 max-w-md font-medium text-[var(--dim)]">
                You have earned {stampSet.size} passport stamp
                {stampSet.size === 1 ? "" : "s"} as a guest so far. Create a free
                account to open your full passport, collect all {badges.length}{" "}
                badges, pin favourites, and unlock every game mode — your guest
                progress moves into your account.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className="rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
                >
                  Create free account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black ring-1 ring-[var(--border)]"
                >
                  Log in
                </button>
              </div>
            </div>
          </div>
        )}
        {view === "passport" && account && (
          <>
            <div className="mx-auto mb-4 w-full max-w-3xl">
              <IdentityBanner
                account={account}
                onAuth={setAuthMode}
                onLeaderboard={() => go("leaderboard")}
              />
            </div>
            <Passport
            stats={badgeStats}
            badges={badges}
            pinnedIds={pinnedIds}
            pinNotice={pinNotice}
            recentStamps={data?.stamps ?? []}
            goPlay={() => go("play")}
              onOpenBadge={openBadge}
              onTogglePin={togglePin}
            />
          </>
        )}
        {view === "countries" && <Explorer stamps={stampSet} />}
        {view === "records" && (
          <RecordsView
            dateKey={todayKey}
            data={data}
            loading={state.isPending}
            stampCount={stampSet.size}
            badgesUnlocked={badgesUnlocked}
            badgesTotal={badges.length}
            pinnedBadges={pinnedBadges}
            upcomingBadge={upcomingBadge}
            onOpenBadge={openBadge}
            account={account}
            onAuth={setAuthMode}
            go={go}
          />
        )}
        {view === "leaderboard" && (
          <Leaderboard token={token} account={account} visitorId={vid} onAuth={setAuthMode} />
        )}
        {INFO_VIEWS.has(view) && (
          <InfoPage
            page={view as InfoView}
            visitorId={vid}
            token={token}
            onNavigate={(target: PublicNavTarget) => go(target as View)}
          />
        )}
      </main>

      {selectedBadge && (
        <BadgeDetail
          badge={selectedBadge}
          unlock={unlockByBadgeId.get(selectedBadge.id)}
          pinned={pinnedIds.includes(selectedBadge.id)}
          pinNotice={pinNotice}
          collection={{ unlocked: badgesUnlocked, total: badges.length }}
          onClose={() => setSelectedBadgeId(null)}
          onTogglePin={togglePin}
          onPlay={(mode) => {
            setSelectedBadgeId(null);
            go(mode as View);
          }}
        />
      )}
      {authMode && !account && (
        <AuthModal
          initialMode={authMode}
          guestId={guestId}
          guestGames={data?.gamesPlayed ?? 0}
          guestStamps={stampSet.size}
          onClose={() => setAuthMode(null)}
          onSuccess={handleAuthSuccess}
        />
      )}
      {mergePrompt && account && (
        <MergePrompt
          guestGames={mergePrompt.games}
          guestStamps={mergePrompt.stamps}
          working={mergeWorking}
          error={mergeError}
          onMerge={() => void handleMerge()}
          onKeepSeparate={() => {
            setMergePrompt(null);
            setNotice(
              "Guest progress kept separate. Log out any time to return to it.",
            );
          }}
        />
      )}
      {accountOpen && account && (
        <AccountModal
          account={account}
          token={token}
          streak={streakInfo.current}
          stamps={stampSet.size}
          badgesUnlocked={badgesUnlocked}
          badgesTotal={badges.length}
          onClose={() => setAccountOpen(false)}
          onLeaderboard={() => {
            setAccountOpen(false);
            go("leaderboard");
          }}
          onLogout={() => void handleLogout()}
          loggingOut={loggingOut}
          onAccountChange={handleAccountChange}
          onSignedOutEverywhere={handleSignedOutEverywhere}
          onDeleted={handleAccountDeleted}
        />
      )}
      <BadgeToast
        badges={toastBadgeIds
          .map((id) => badges.find((b) => b.id === id))
          .filter((b): b is Badge => Boolean(b))}
        onView={() => {
          setToastBadgeIds([]);
          go("passport");
        }}
        onClose={() => setToastBadgeIds([])}
      />

      <footer className="mx-auto w-full max-w-5xl px-4 pb-28 md:pb-8">
        <div className="border-t border-[var(--border)] pt-5 text-center">
          <nav aria-label="About and legal" className="flex flex-wrap justify-center gap-x-1 gap-y-1">
            {(
              [
                ["about", "About"],
                ["how-to-play", "How to Play"],
                ["faq", "FAQ"],
                ["privacy", "Privacy Policy"],
                ["terms", "Terms of Use"],
                ["contact", "Contact"],
                ["sources", "Data Sources"],
              ] as Array<[View, string]>
            ).map(([target, label]) => (
              <button
                key={target}
                type="button"
                aria-current={view === target ? "page" : undefined}
                onClick={() => go(target)}
                className={`rounded-full px-3 py-2 text-sm font-bold transition hover:text-[var(--text)] ${
                  view === target ? "text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
          <p className="mt-3 font-bold">
            © {new Date().getFullYear()} GeoQuest Daily. All rights reserved.
          </p>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--dim)]">
            Country data: mledoze/countries · Population: World Bank (latest available
            year per country) · Flags: FlagCDN · Outlines: Natural Earth via
            world.geo.json. A new mystery country arrives every day at 00:00 UTC.
            Boxes labelled Advertisement are placeholders; no real ads are running yet.
          </p>
        </div>
      </footer>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/96 pb-safe backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-7">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.view;
            return (
              <button
                key={item.view}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => go(item.view)}
                className={`flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-2 text-[10px] font-bold ${
                  active ? "text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                <Icon size={21} aria-hidden />
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function LockedMode({
  title,
  onAuth,
  onPlayBasic,
}: {
  title: string;
  onAuth: (mode: "login" | "register") => void;
  onPlayBasic: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="rounded-[var(--radius)] bg-[var(--surface)] px-6 py-10 text-center ring-1 ring-[var(--border)]">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)] ring-1 ring-[var(--border)]">
          <Lock size={30} aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-black">{title} is for registered players</h1>
        <p className="mx-auto mt-2 max-w-md font-medium text-[var(--dim)]">
          Guests can play Mystery Country, Flag Quiz, Capital Quiz and Higher or
          Lower. Create a free account — just a username and password — to unlock
          every mode, your Passport &amp; Badges, and a leaderboard place. Your
          guest progress moves into your account.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => onAuth("register")}
            className="rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            Create free account
          </button>
          <button
            type="button"
            onClick={() => onAuth("login")}
            className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black ring-1 ring-[var(--border)]"
          >
            Log in
          </button>
          <button
            type="button"
            onClick={onPlayBasic}
            className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black ring-1 ring-[var(--border)]"
          >
            Play guest modes
          </button>
        </div>
      </div>
    </div>
  );
}

function ModeCard({
  card,
  best,
  locked,
  onClick,
}: {
  card: (typeof MODE_CARDS)[number];
  best: number | null;
  locked: boolean;
  onClick: () => void;
}) {
  const Icon = card.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        locked
          ? `${card.title} — locked for guests. Create an account or log in to play.`
          : card.title
      }
      className={`group relative rounded-[var(--radius)] bg-[var(--surface)] px-5 py-5 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)] ${locked ? "opacity-90" : ""}`}
    >
      {locked && (
        <span className="absolute top-4 right-4 inline-flex items-center gap-1 rounded-full bg-[var(--navy)] px-2.5 py-1 text-xs font-black text-white dark:text-[#0b2a4a]">
          <Lock size={13} aria-hidden /> Registered
        </span>
      )}
      <span
        className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
          locked
            ? "bg-[var(--surface-alt)] text-[var(--dim)] ring-1 ring-[var(--border)]"
            : "bg-[var(--teal)]/15 text-[var(--teal)]"
        }`}
      >
        <Icon size={26} aria-hidden />
      </span>
      <span className="mt-3 block pr-24 text-xl font-black">{card.title}</span>
      <span className="mt-1 block font-medium text-[var(--dim)]">{card.blurb}</span>
      {locked ? (
        <span className="mt-3 inline-flex items-center gap-1.5 font-black text-[var(--accent)]">
          <Lock size={16} aria-hidden /> Create a free account to play
        </span>
      ) : (
        <span className="mt-3 inline-flex items-center gap-1.5 font-black text-[var(--accent)]">
          <Play size={16} aria-hidden /> Play
          {best !== null && (
            <span className="ml-2 inline-flex items-center gap-1 text-sm font-bold text-[var(--dim)]">
              <Trophy size={14} aria-hidden /> {card.bestLabel(best)}
            </span>
          )}
        </span>
      )}
    </button>
  );
}

function HomeView({
  dateKey,
  dailyStatus,
  todayScore,
  streak,
  countdown,
  best,
  gamesPlayed,
  stampCount,
  badgesUnlocked,
  badgesTotal,
  trioToday,
  pinnedBadges,
  upcomingBadge,
  onOpenBadge,
  account,
  token,
  onAuth,
  go,
}: {
  dateKey: string;
  dailyStatus: "new" | "playing" | "done";
  todayScore?: number;
  streak: number;
  countdown: number;
  best?: State["best"];
  gamesPlayed: number;
  stampCount: number;
  badgesUnlocked: number;
  badgesTotal: number;
  trioToday: State["trioToday"];
  pinnedBadges: Badge[];
  upcomingBadge: Badge | null;
  onOpenBadge: (badge: Badge) => void;
  account: Account | null;
  token: string;
  onAuth: (mode: "login" | "register") => void;
  go: (v: View) => void;
}) {
  const todayKey = dateKey;
  return (
    <div>
      <div className="mb-4">
        <IdentityBanner
          account={account}
          onAuth={onAuth}
          onLeaderboard={() => go("leaderboard")}
        />
      </div>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0b2a4a] px-5 py-8 text-white sm:px-8 sm:py-10">
        <svg
          viewBox="0 0 720 360"
          aria-hidden
          className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
          preserveAspectRatio="xMidYMid slice"
        >
          <path d={WORLD_PATH} fill="#2bc4c4" />
        </svg>
        <div className="relative max-w-xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-bold">
            <CalendarDays size={15} aria-hidden /> Daily #{dailyNumber(todayKey)} is live
          </p>
          <h1 className="mt-4 text-4xl leading-[1.05] font-black tracking-tight sm:text-5xl">
            One mystery country.
            <br />
            Six clues. <span className="text-[#ff8a3d]">Every day.</span>
          </h1>
          <p className="mt-3 text-lg font-medium text-white/80">
            Guess today&apos;s country from its region, language, currency and flag —
            then keep your streak alive with flag and capital quizzes and Higher or Lower.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => go("daily")}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-7 py-3.5 text-lg font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <Play size={20} aria-hidden />
              {dailyStatus === "done"
                ? "See today's result"
                : dailyStatus === "playing"
                  ? "Continue today's quest"
                  : "Play today's quest"}
            </button>
            <span className="inline-flex items-center gap-1.5 font-bold text-white/85">
              <Flame size={18} className="text-[#ff8a3d]" aria-hidden />
              {streak} day streak
            </span>
            <span className="inline-flex items-center gap-1.5 font-bold text-white/85">
              <Timer size={18} aria-hidden /> Next in {fmtCountdown(countdown)}
            </span>
          </div>
          {dailyStatus === "done" && todayScore !== undefined && (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 font-bold">
              {todayScore > 0 ? (
                <>
                  <Check size={16} aria-hidden /> Solved today · {todayScore} points
                </>
              ) : (
                <>
                  <X size={16} aria-hidden /> Today&apos;s country got away — back tomorrow!
                </>
              )}
            </p>
          )}
        </div>
      </section>

      {/* Passport strip */}
      <button
        type="button"
        onClick={() => go("passport")}
        className="mt-4 flex w-full items-center gap-4 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
          <Stamp size={26} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-black">
            Your Passport · {stampCount}/193 stamps
          </span>
          <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[var(--border)]">
            <span
              className="block h-full rounded-full bg-[var(--accent)]"
              style={{ width: `${Math.round((stampCount / 193) * 100)}%` }}
            />
          </span>
          <span className="mt-1.5 block text-sm font-semibold text-[var(--dim)]">
            {!account
              ? "Passport & Badges unlock with a free account — your guest stamps move with you."
              : stampCount === 0
                ? "Answer countries correctly in any game to start collecting."
                : "Keep playing to stamp the rest of the world."}
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 font-black ring-1 ring-[var(--border)]">
          {account ? (
            <>
              <Award size={16} className="text-[var(--accent)]" aria-hidden />
              {badgesUnlocked}/{badgesTotal}
              <span className="sr-only">badges unlocked</span>
            </>
          ) : (
            <>
              <Lock size={15} className="text-[var(--dim)]" aria-hidden /> Registered
            </>
          )}
        </span>
      </button>

      {account && (pinnedBadges.length > 0 || upcomingBadge) && (
        <div className="mt-4 space-y-3">
          {pinnedBadges.length > 0 && (
            <div>
              <h2 className="mb-2 flex items-center gap-1.5 font-black">
                <Award size={18} className="text-[var(--accent)]" aria-hidden />
                Pinned badges
              </h2>
              <PinnedBadges badges={pinnedBadges} onOpen={onOpenBadge} />
            </div>
          )}
          {upcomingBadge && (
            <NextBadgeCard badge={upcomingBadge} onOpen={onOpenBadge} />
          )}
        </div>
      )}

      {/* Country of the Day + Daily Trio */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CountryOfDayCard dateKey={todayKey} />
        <section
          aria-label="Daily Trio"
          className="flex flex-col rounded-[var(--radius)] bg-[var(--navy)] px-5 py-5 text-white dark:text-[#0b2a4a]"
        >
          <p className="inline-flex items-center gap-1.5 text-sm font-black tracking-wide uppercase opacity-80">
            <CalendarCheck size={17} aria-hidden /> Daily Trio #{dailyNumber(todayKey)}
          </p>
          <h2 className="mt-3 text-2xl font-black">
            {!account
              ? "Daily Trio is for registered players"
              : trioToday
                ? `Today's trio: ${trioToday.score}/3`
                : "Three quick challenges, same for everyone today"}
          </h2>
          <p className="mt-1.5 flex-1 font-medium opacity-80">
            {!account
              ? "One flag, one capital, one higher-or-lower every day. Create a free account to unlock the trio and every other mode."
              : trioToday
                ? trioToday.score === 3
                  ? "A perfect trio! Three fresh challenges arrive tomorrow at 00:00 UTC."
                  : "Done for today — three fresh challenges arrive tomorrow at 00:00 UTC."
                : "One flag, one capital, one higher-or-lower. Two minutes, three chances to earn passport stamps."}
          </p>
          <button
            type="button"
            onClick={() => (account ? go("trio") : onAuth("register"))}
            className="mt-4 inline-flex items-center justify-center gap-2 self-start rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            {account ? (
              <>
                <Play size={18} aria-hidden />
                {trioToday ? "See today's trio result" : "Play today's trio"}
              </>
            ) : (
              <>
                <Lock size={18} aria-hidden /> Create free account to unlock
              </>
            )}
          </button>
        </section>
      </div>

      {/* Modes */}
      <div className="mt-8 flex items-end justify-between gap-3">
        <SectionTitle>More ways to play</SectionTitle>
        {gamesPlayed > 0 && (
          <span className="text-sm font-bold text-[var(--dim)]">
            {gamesPlayed} game{gamesPlayed === 1 ? "" : "s"} played
          </span>
        )}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {MODE_CARDS.map((card) => (
          <ModeCard
            key={card.view}
            card={card}
            best={best?.[card.bestKey] ?? null}
            locked={!account && !card.guestAllowed}
            onClick={() =>
              !account && !card.guestAllowed ? onAuth("register") : go(card.view)
            }
          />
        ))}
      </div>

      <div className="mt-6">
        <LeaderboardPreview
          token={token}
          account={account}
          onOpen={() => go("leaderboard")}
          onAuth={onAuth}
        />
      </div>

      <div className="mt-6">
        <AdSlot />
      </div>

      {/* How it works */}
      <div className="mt-8">
        <SectionTitle>How GeoQuest works</SectionTitle>
        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            [
              "1 · Read the clue",
              "Every day at 00:00 UTC a new mystery country appears, the same for every player on Earth.",
            ],
            [
              "2 · Guess smart",
              "Wrong guesses reveal the next clue and show how far away you are — with a compass arrow pointing the way.",
            ],
            [
              "3 · Duel, stamp & streak",
              "Challenge a friend to the same 5 questions, drop pins on the world map, chain border crossings, collect passport stamps, climb the leaderboard, and come back tomorrow to grow your streak. Guests play free; a simple username-and-password account puts you on the board.",
            ],
          ].map(([title, text]) => (
            <li
              key={title}
              className="rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 ring-1 ring-[var(--border)]"
            >
              <p className="font-black text-[var(--teal)]">{title}</p>
              <p className="mt-1 font-medium text-[var(--dim)]">{text}</p>
            </li>
          ))}
        </ol>
      </div>

      <button
        type="button"
        onClick={() => go("countries")}
        className="mt-6 flex w-full items-center gap-4 rounded-[var(--radius)] bg-[var(--navy)] px-5 py-5 text-left text-white transition hover:brightness-125 dark:text-[#0b2a4a]"
      >
        <BookOpen size={30} aria-hidden className="shrink-0" />
        <span>
          <span className="block text-xl font-black">Explore all 193 countries</span>
          <span className="block font-medium opacity-75">
            Flags, capitals, populations and neighbours — your geography cheat sheet.
          </span>
        </span>
      </button>
    </div>
  );
}

function RecordsView({
  dateKey,
  data,
  loading,
  stampCount,
  badgesUnlocked,
  badgesTotal,
  pinnedBadges,
  upcomingBadge,
  onOpenBadge,
  account,
  onAuth,
  go,
}: {
  dateKey: string;
  data?: State;
  loading: boolean;
  stampCount: number;
  badgesUnlocked: number;
  badgesTotal: number;
  pinnedBadges: Badge[];
  upcomingBadge: Badge | null;
  onOpenBadge: (badge: Badge) => void;
  account: Account | null;
  onAuth: (mode: "login" | "register") => void;
  go: (v: View) => void;
}) {
  const todayKey = dateKey;
  const info = streaks(data?.dailyHistory ?? [], todayKey);
  const last14 = useMemo(() => {
    const byDate = new Map((data?.dailyHistory ?? []).map((h) => [h.dateKey, h]));
    return Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.parse(`${todayKey}T00:00:00Z`) - (13 - i) * 86400000);
      const key = utcDateKey(d);
      return { key, record: byDate.get(key), isToday: i === 13 };
    });
  }, [data, todayKey]);

  if (loading) {
    return <p className="py-10 text-center font-bold text-[var(--dim)]">Loading your records…</p>;
  }

  const empty = !data || data.gamesPlayed === 0;
  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="text-3xl font-black tracking-tight">Your Records</h1>
      <p className="mt-1 text-[var(--dim)]">
        {account
          ? `Saved to @${account.username} — your streaks and best scores count on the leaderboard.`
          : "Guest records saved on this browser. Create an account to keep them and appear on the leaderboard."}
      </p>
      <div className="mt-4">
        <IdentityBanner
          account={account}
          onAuth={onAuth}
          onLeaderboard={() => go("leaderboard")}
        />
      </div>

      {account && (pinnedBadges.length > 0 || upcomingBadge) && (
        <div className="mt-5 space-y-4">
          {pinnedBadges.length > 0 && (
            <div>
              <SectionTitle>Pinned badges</SectionTitle>
              <div className="mt-3">
                <PinnedBadges badges={pinnedBadges} onOpen={onOpenBadge} />
              </div>
            </div>
          )}
          {upcomingBadge && (
            <NextBadgeCard badge={upcomingBadge} onOpen={onOpenBadge} />
          )}
        </div>
      )}

      {empty ? (
        <div className="mt-6 rounded-[var(--radius)] bg-[var(--surface)] px-6 py-10 text-center ring-1 ring-[var(--border)]">
          <Trophy size={40} className="mx-auto text-[var(--accent)]" aria-hidden />
          <p className="mt-3 text-xl font-black">No games yet</p>
          <p className="mx-auto mt-1 max-w-sm font-medium text-[var(--dim)]">
            Play today&apos;s mystery country to start your streak and fill this page.
          </p>
          <button
            type="button"
            onClick={() => go("daily")}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            <Play size={18} aria-hidden /> Play today&apos;s quest
          </button>
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Current streak", `${info.current} day${info.current === 1 ? "" : "s"}`],
              ["Best streak", `${info.best} day${info.best === 1 ? "" : "s"}`],
              ["Daily played", String(info.played)],
              [
                "Daily win rate",
                info.played ? `${Math.round((info.wins / info.played) * 100)}%` : "—",
              ],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-[var(--radius)] bg-[var(--surface)] px-4 py-4 text-center ring-1 ring-[var(--border)]"
              >
                <p className="text-2xl font-black">{value}</p>
                <p className="mt-0.5 text-xs font-bold tracking-wide text-[var(--dim)] uppercase">
                  {label}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 ring-1 ring-[var(--border)]">
            <SectionTitle>Last 14 days</SectionTitle>
            <div className="mt-3 flex justify-between gap-1">
              {last14.map(({ key, record, isToday }) => (
                <div key={key} className="flex flex-col items-center gap-1.5">
                  <span
                    title={`${key}${record ? ` — ${record.detail}, ${record.score} pts` : " — not played"}`}
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-black ${
                      record
                        ? record.score > 0
                          ? "bg-[var(--green)] text-white"
                          : "bg-[var(--red)] text-white"
                        : "bg-[var(--surface-alt)] text-[var(--dim)] ring-1 ring-[var(--border)]"
                    } ${isToday ? "ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--surface)]" : ""}`}
                  >
                    {record ? (record.score > 0 ? <Check size={15} aria-hidden /> : <X size={15} aria-hidden />) : "·"}
                  </span>
                  <span className="text-[10px] font-bold text-[var(--dim)]">
                    {key.slice(8)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => go("passport")}
            className="mt-6 flex w-full items-center gap-4 rounded-[var(--radius)] bg-[var(--navy)] px-5 py-4 text-left text-white transition hover:brightness-125 dark:text-[#0b2a4a]"
          >
            <Stamp size={30} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black">
                Passport · {stampCount}/193 stamps
              </span>
              <span className="block font-medium opacity-75">
                {account
                  ? `${badgesUnlocked} of ${badgesTotal} badges unlocked — tap to view your collection.`
                  : "Passport & Badges unlock with a free account — your guest stamps move with you."}
              </span>
            </span>
            <Award size={26} aria-hidden className="shrink-0" />
          </button>

          <div className="mt-6">
            <SectionTitle>Personal bests</SectionTitle>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MODE_CARDS.map((card) => {
                const best = data.best[card.bestKey];
                const Icon = card.icon;
                const locked = !account && !card.guestAllowed;
                return (
                  <button
                    key={card.view}
                    type="button"
                    aria-label={
                      locked
                        ? `${card.title} — locked for guests. Create an account or log in to play.`
                        : card.title
                    }
                    onClick={() => (locked ? onAuth("register") : go(card.view))}
                    className="flex items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3.5 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
                  >
                    <Icon
                      size={24}
                      className={`shrink-0 ${locked ? "text-[var(--dim)]" : "text-[var(--teal)]"}`}
                      aria-hidden
                    />
                    <span className="flex-1 font-black">{card.title}</span>
                    {locked ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--dim)]">
                        <Lock size={15} aria-hidden /> Registered only
                      </span>
                    ) : (
                      <span className="font-bold text-[var(--dim)]">
                        {best !== null ? card.bestLabel(best) : "Not played"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <SectionTitle>Recent games</SectionTitle>
            <ul className="mt-3 space-y-2">
              {data.recent.map((r, i) => (
                <li
                  key={`${r.createdAt}-${i}`}
                  className="flex items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3 ring-1 ring-[var(--border)]"
                >
                  <span className="font-black capitalize">
                    {r.mode === "higherlower"
                      ? "Higher or Lower"
                      : r.mode === "timeattack"
                        ? "Time Attack"
                        : r.mode === "challenge"
                          ? "Duel"
                          : r.mode === "mappin"
                            ? "World Map Pin"
                            : r.mode === "borderchain"
                              ? "Border Chain"
                              : r.mode === "trio"
                                ? "Daily Trio"
                                : r.mode}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium text-[var(--dim)]">
                    {r.mode === "daily" ? r.detail : r.detail}
                  </span>
                  <span className="font-bold text-[var(--dim)]">{r.dateKey}</span>
                  <span className="font-black text-[var(--teal)]">
                    {r.mode === "daily" || r.mode === "mappin"
                      ? `${r.score.toLocaleString("en-US")} pts`
                      : r.mode === "higherlower"
                        ? `streak ${r.score}`
                        : r.mode === "timeattack"
                          ? `${r.score} correct`
                          : r.mode === "borderchain"
                            ? `${r.score} links`
                            : `${r.score}/${r.total}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}

      <div className="mt-8">
        <AdSlot />
      </div>
    </div>
  );
}
