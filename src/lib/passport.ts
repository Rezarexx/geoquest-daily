import { COUNTRIES } from "../data/countries";
import type { Mode } from "./game";

export const REGIONS = ["Africa", "Americas", "Asia", "Europe", "Oceania"] as const;

export type BadgeTier = "bronze" | "silver" | "gold" | "platinum";
export type BadgeCategory =
  | "daily"
  | "quizzes"
  | "arcade"
  | "social"
  | "passport"
  | "milestones";

export const BADGE_TIERS: Array<{ id: BadgeTier; label: string }> = [
  { id: "bronze", label: "Bronze" },
  { id: "silver", label: "Silver" },
  { id: "gold", label: "Gold" },
  { id: "platinum", label: "Platinum" },
];

export const BADGE_CATEGORIES: Array<{ id: BadgeCategory; label: string }> = [
  { id: "daily", label: "Daily & Streak" },
  { id: "quizzes", label: "Quizzes" },
  { id: "arcade", label: "Arcade" },
  { id: "social", label: "Duels & Trio" },
  { id: "passport", label: "Passport" },
  { id: "milestones", label: "Milestones" },
];

export function tierLabel(tier: BadgeTier): string {
  return BADGE_TIERS.find((t) => t.id === tier)?.label ?? tier;
}

export function categoryLabel(category: BadgeCategory): string {
  return BADGE_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

export interface BadgeStats {
  gamesPlayed: number;
  dailyWins: number;
  dailyPlayed: number;
  /** Mystery Countries solved with only the first clue (100 points). */
  dailyPerfect: number;
  bestDailyStreak: number;
  bestFlag: number | null;
  bestCapital: number | null;
  bestOutline: number | null;
  bestHigherLower: number | null;
  bestTimeAttack: number | null;
  bestChallenge: number | null;
  bestMapPin: number | null;
  bestBorderChain: number | null;
  bestCurrency: number | null;
  bestLanguage: number | null;
  trioPerfect: number;
  trioPlayed: number;
  challengeWins: number;
  challengePlayed: number;
  /** Correct answers summed over every mode except Daily and Map Pin points. */
  totalCorrect: number;
  /** Finished games per mode, used for the mode-explorer badges. */
  gamesByMode: Record<Mode, number>;
  stampCodes: Set<string>;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  category: BadgeCategory;
  tier: BadgeTier;
  /** Icon key resolved to a Lucide icon in components/Badges.tsx. */
  icon: string;
  /** Game mode that earns this badge, for the "Play to earn" shortcut. */
  mode: Mode | null;
  /** Current progress value (capped at target for display). */
  progress: number;
  target: number;
  unlocked: boolean;
  /** Extra context for progress whose target needs explaining. */
  progressNote?: string;
}

export function stampedRegions(stampCodes: Set<string>): Set<string> {
  const regions = new Set<string>();
  for (const c of COUNTRIES) {
    if (stampCodes.has(c.code3)) regions.add(c.region);
  }
  return regions;
}

export function regionStampCounts(
  stampCodes: Set<string>,
): Array<{ region: string; stamped: number; total: number }> {
  return REGIONS.map((region) => {
    const inRegion = COUNTRIES.filter((c) => c.region === region);
    return {
      region,
      stamped: inRegion.filter((c) => stampCodes.has(c.code3)).length,
      total: inRegion.length,
    };
  });
}

type BadgeDef = Omit<Badge, "unlocked" | "progress"> & { value: number };

export function computeBadges(s: BadgeStats): Badge[] {
  const stamps = s.stampCodes.size;
  const regions = stampedRegions(s.stampCodes).size;
  const modesPlayed = Object.values(s.gamesByMode).filter((n) => n > 0).length;
  const quizBests = [s.bestFlag, s.bestCapital, s.bestOutline, s.bestCurrency, s.bestLanguage];
  const quizzesAt8 = quizBests.filter((best) => (best ?? 0) >= 8).length;
  // Region closest to completion, for the "complete one region" badge.
  const closestRegion = regionStampCounts(s.stampCodes).sort(
    (a, b) => b.stamped / b.total - a.stamped / a.total,
  )[0] ?? { region: "Oceania", stamped: 0, total: 1 };

  const defs: BadgeDef[] = [
    /* ---------------- Daily & Streak ---------------- */
    {
      id: "daily-detective",
      name: "Daily Detective",
      description: "Solve a Mystery Country",
      category: "daily",
      tier: "bronze",
      icon: "compass",
      mode: "daily",
      value: s.dailyWins,
      target: 1,
    },
    {
      id: "daily-sleuth",
      name: "Daily Sleuth",
      description: "Solve 10 Mystery Countries",
      category: "daily",
      tier: "silver",
      icon: "search",
      mode: "daily",
      value: s.dailyWins,
      target: 10,
    },
    {
      id: "daily-mastermind",
      name: "Daily Mastermind",
      description: "Solve 30 Mystery Countries",
      category: "daily",
      tier: "gold",
      icon: "brain",
      mode: "daily",
      value: s.dailyWins,
      target: 30,
    },
    {
      id: "one-clue-wonder",
      name: "One-Clue Wonder",
      description: "Solve a Mystery Country with only the first clue (100 points)",
      category: "daily",
      tier: "bronze",
      icon: "lightbulb",
      mode: "daily",
      value: s.dailyPerfect,
      target: 1,
    },
    {
      id: "clue-whisperer",
      name: "Clue Whisperer",
      description: "Solve 3 Mystery Countries with only the first clue",
      category: "daily",
      tier: "silver",
      icon: "eye",
      mode: "daily",
      value: s.dailyPerfect,
      target: 3,
    },
    {
      id: "mind-reader",
      name: "Mind Reader",
      description: "Solve 10 Mystery Countries with only the first clue",
      category: "daily",
      tier: "gold",
      icon: "sparkles",
      mode: "daily",
      value: s.dailyPerfect,
      target: 10,
    },
    {
      id: "daily-regular",
      name: "Daily Regular",
      description: "Play the Mystery Country on 7 different days",
      category: "daily",
      tier: "bronze",
      icon: "calendar-days",
      mode: "daily",
      value: s.dailyPlayed,
      target: 7,
    },
    {
      id: "daily-devotee",
      name: "Daily Devotee",
      description: "Play the Mystery Country on 30 different days",
      category: "daily",
      tier: "silver",
      icon: "calendar-check",
      mode: "daily",
      value: s.dailyPlayed,
      target: 30,
    },
    {
      id: "daily-legend",
      name: "Daily Legend",
      description: "Play the Mystery Country on 100 different days",
      category: "daily",
      tier: "gold",
      icon: "crown",
      mode: "daily",
      value: s.dailyPlayed,
      target: 100,
    },
    {
      id: "warming-up",
      name: "Warming Up",
      description: "Reach a 3-day daily streak",
      category: "daily",
      tier: "bronze",
      icon: "sun",
      mode: "daily",
      value: s.bestDailyStreak,
      target: 3,
    },
    {
      id: "7-day-explorer",
      name: "7-Day Explorer",
      description: "Reach a 7-day daily streak",
      category: "daily",
      tier: "silver",
      icon: "flame",
      mode: "daily",
      value: s.bestDailyStreak,
      target: 7,
    },
    {
      id: "fortnight-flame",
      name: "Fortnight Flame",
      description: "Reach a 14-day daily streak",
      category: "daily",
      tier: "gold",
      icon: "flame",
      mode: "daily",
      value: s.bestDailyStreak,
      target: 14,
    },
    {
      id: "month-of-quests",
      name: "Month of Quests",
      description: "Reach a 30-day daily streak",
      category: "daily",
      tier: "platinum",
      icon: "gem",
      mode: "daily",
      value: s.bestDailyStreak,
      target: 30,
    },

    /* ---------------- Quizzes ---------------- */
    {
      id: "flag-finder",
      name: "Flag Finder",
      description: "Score 7/10 in the Flag Quiz",
      category: "quizzes",
      tier: "bronze",
      icon: "flag",
      mode: "flag",
      value: s.bestFlag ?? 0,
      target: 7,
    },
    {
      id: "flag-master",
      name: "Flag Master",
      description: "Score 9/10 in the Flag Quiz",
      category: "quizzes",
      tier: "silver",
      icon: "flag",
      mode: "flag",
      value: s.bestFlag ?? 0,
      target: 9,
    },
    {
      id: "flag-perfect",
      name: "Flag Perfectionist",
      description: "Score a perfect 10/10 in the Flag Quiz",
      category: "quizzes",
      tier: "gold",
      icon: "badge-check",
      mode: "flag",
      value: s.bestFlag ?? 0,
      target: 10,
    },
    {
      id: "capital-scout",
      name: "Capital Scout",
      description: "Score 7/10 in the Capital Quiz",
      category: "quizzes",
      tier: "bronze",
      icon: "landmark",
      mode: "capital",
      value: s.bestCapital ?? 0,
      target: 7,
    },
    {
      id: "capital-hunter",
      name: "Capital Hunter",
      description: "Score 9/10 in the Capital Quiz",
      category: "quizzes",
      tier: "silver",
      icon: "landmark",
      mode: "capital",
      value: s.bestCapital ?? 0,
      target: 9,
    },
    {
      id: "capital-perfect",
      name: "Capital Perfectionist",
      description: "Score a perfect 10/10 in the Capital Quiz",
      category: "quizzes",
      tier: "gold",
      icon: "badge-check",
      mode: "capital",
      value: s.bestCapital ?? 0,
      target: 10,
    },
    {
      id: "outline-spotter",
      name: "Outline Spotter",
      description: "Score 7/10 in the Outline Quiz",
      category: "quizzes",
      tier: "bronze",
      icon: "shapes",
      mode: "outline",
      value: s.bestOutline ?? 0,
      target: 7,
    },
    {
      id: "outline-ace",
      name: "Outline Ace",
      description: "Score 9/10 in the Outline Quiz",
      category: "quizzes",
      tier: "silver",
      icon: "shapes",
      mode: "outline",
      value: s.bestOutline ?? 0,
      target: 9,
    },
    {
      id: "outline-perfect",
      name: "Shape Shifter",
      description: "Score a perfect 10/10 in the Outline Quiz",
      category: "quizzes",
      tier: "gold",
      icon: "badge-check",
      mode: "outline",
      value: s.bestOutline ?? 0,
      target: 10,
    },
    {
      id: "coin-collector",
      name: "Coin Collector",
      description: "Score 7/10 in the Currency Quiz",
      category: "quizzes",
      tier: "bronze",
      icon: "coins",
      mode: "currency",
      value: s.bestCurrency ?? 0,
      target: 7,
    },
    {
      id: "money-matters",
      name: "Money Matters",
      description: "Score 9/10 in the Currency Quiz",
      category: "quizzes",
      tier: "silver",
      icon: "coins",
      mode: "currency",
      value: s.bestCurrency ?? 0,
      target: 9,
    },
    {
      id: "mint-condition",
      name: "Mint Condition",
      description: "Score a perfect 10/10 in the Currency Quiz",
      category: "quizzes",
      tier: "gold",
      icon: "badge-check",
      mode: "currency",
      value: s.bestCurrency ?? 0,
      target: 10,
    },
    {
      id: "language-learner",
      name: "Language Learner",
      description: "Score 7/10 in the Language Quiz",
      category: "quizzes",
      tier: "bronze",
      icon: "languages",
      mode: "language",
      value: s.bestLanguage ?? 0,
      target: 7,
    },
    {
      id: "polyglot",
      name: "Polyglot",
      description: "Score 9/10 in the Language Quiz",
      category: "quizzes",
      tier: "silver",
      icon: "languages",
      mode: "language",
      value: s.bestLanguage ?? 0,
      target: 9,
    },
    {
      id: "native-speaker",
      name: "Native Speaker",
      description: "Score a perfect 10/10 in the Language Quiz",
      category: "quizzes",
      tier: "gold",
      icon: "badge-check",
      mode: "language",
      value: s.bestLanguage ?? 0,
      target: 10,
    },
    {
      id: "quiz-all-rounder",
      name: "Quiz All-Rounder",
      description: "Score 8/10 or more in all five quizzes (flag, capital, outline, currency, language)",
      category: "quizzes",
      tier: "gold",
      icon: "graduation-cap",
      mode: "flag",
      value: quizzesAt8,
      target: 5,
      progressNote: "Quizzes with a best score of 8/10 or more",
    },

    /* ---------------- Arcade ---------------- */
    {
      id: "good-instincts",
      name: "Good Instincts",
      description: "Survive 5 Higher-or-Lower rounds in one run",
      category: "arcade",
      tier: "bronze",
      icon: "arrow-up-down",
      mode: "higherlower",
      value: s.bestHigherLower ?? 0,
      target: 5,
    },
    {
      id: "streak-survivor",
      name: "Streak Survivor",
      description: "Survive 10 Higher-or-Lower rounds in one run",
      category: "arcade",
      tier: "silver",
      icon: "scale",
      mode: "higherlower",
      value: s.bestHigherLower ?? 0,
      target: 10,
    },
    {
      id: "unstoppable",
      name: "Unstoppable",
      description: "Survive 20 Higher-or-Lower rounds in one run",
      category: "arcade",
      tier: "gold",
      icon: "infinity",
      mode: "higherlower",
      value: s.bestHigherLower ?? 0,
      target: 20,
    },
    {
      id: "quick-thinker",
      name: "Quick Thinker",
      description: "Answer 8 correctly in one Time Attack",
      category: "arcade",
      tier: "bronze",
      icon: "timer",
      mode: "timeattack",
      value: s.bestTimeAttack ?? 0,
      target: 8,
    },
    {
      id: "speedster",
      name: "Speedster",
      description: "Answer 12 correctly in one Time Attack",
      category: "arcade",
      tier: "silver",
      icon: "zap",
      mode: "timeattack",
      value: s.bestTimeAttack ?? 0,
      target: 12,
    },
    {
      id: "lightning-brain",
      name: "Lightning Brain",
      description: "Answer 18 correctly in one Time Attack",
      category: "arcade",
      tier: "gold",
      icon: "rocket",
      mode: "timeattack",
      value: s.bestTimeAttack ?? 0,
      target: 18,
    },
    {
      id: "on-the-map",
      name: "On the Map",
      description: "Score 2,000+ points in World Map Pin",
      category: "arcade",
      tier: "bronze",
      icon: "map-pin",
      mode: "mappin",
      value: s.bestMapPin ?? 0,
      target: 2000,
    },
    {
      id: "pinpoint",
      name: "Pinpoint",
      description: "Score 3,500+ points in World Map Pin",
      category: "arcade",
      tier: "silver",
      icon: "crosshair",
      mode: "mappin",
      value: s.bestMapPin ?? 0,
      target: 3500,
    },
    {
      id: "human-gps",
      name: "Human GPS",
      description: "Score 4,500+ points in World Map Pin",
      category: "arcade",
      tier: "gold",
      icon: "target",
      mode: "mappin",
      value: s.bestMapPin ?? 0,
      target: 4500,
    },
    {
      id: "border-hopper",
      name: "Border Hopper",
      description: "Chain 4 border crossings in Border Chain",
      category: "arcade",
      tier: "bronze",
      icon: "footprints",
      mode: "borderchain",
      value: s.bestBorderChain ?? 0,
      target: 4,
    },
    {
      id: "border-runner",
      name: "Border Runner",
      description: "Chain 8 border crossings in Border Chain",
      category: "arcade",
      tier: "silver",
      icon: "route",
      mode: "borderchain",
      value: s.bestBorderChain ?? 0,
      target: 8,
    },
    {
      id: "continental-crosser",
      name: "Continental Crosser",
      description: "Chain 15 border crossings in Border Chain",
      category: "arcade",
      tier: "gold",
      icon: "mountain",
      mode: "borderchain",
      value: s.bestBorderChain ?? 0,
      target: 15,
    },
    {
      id: "across-the-continent",
      name: "Across the Continent",
      description: "Chain 25 border crossings in Border Chain",
      category: "arcade",
      tier: "platinum",
      icon: "backpack",
      mode: "borderchain",
      value: s.bestBorderChain ?? 0,
      target: 25,
    },

    /* ---------------- Duels & Trio ---------------- */
    {
      id: "challenger",
      name: "Challenger",
      description: "Play 3 Challenge-a-Friend duels",
      category: "social",
      tier: "bronze",
      icon: "swords",
      mode: "challenge",
      value: s.challengePlayed,
      target: 3,
    },
    {
      id: "duelist",
      name: "Duelist",
      description: "Win a Challenge-a-Friend duel",
      category: "social",
      tier: "bronze",
      icon: "shield",
      mode: "challenge",
      value: s.challengeWins,
      target: 1,
    },
    {
      id: "duel-champion",
      name: "Duel Champion",
      description: "Win 5 Challenge-a-Friend duels",
      category: "social",
      tier: "silver",
      icon: "trophy",
      mode: "challenge",
      value: s.challengeWins,
      target: 5,
    },
    {
      id: "duel-legend",
      name: "Duel Legend",
      description: "Win 15 Challenge-a-Friend duels",
      category: "social",
      tier: "gold",
      icon: "crown",
      mode: "challenge",
      value: s.challengeWins,
      target: 15,
    },
    {
      id: "perfect-duel",
      name: "Perfect Duel",
      description: "Score 5/5 in a Challenge-a-Friend duel",
      category: "social",
      tier: "gold",
      icon: "star",
      mode: "challenge",
      value: s.bestChallenge ?? 0,
      target: 5,
    },
    {
      id: "trio-star",
      name: "Trio Star",
      description: "Score a perfect 3/3 in the Daily Trio",
      category: "social",
      tier: "bronze",
      icon: "star",
      mode: "trio",
      value: s.trioPerfect,
      target: 1,
    },
    {
      id: "trio-pro",
      name: "Trio Pro",
      description: "Score a perfect 3/3 in the Daily Trio 5 times",
      category: "social",
      tier: "silver",
      icon: "medal",
      mode: "trio",
      value: s.trioPerfect,
      target: 5,
    },
    {
      id: "trio-legend",
      name: "Trio Legend",
      description: "Score a perfect 3/3 in the Daily Trio 15 times",
      category: "social",
      tier: "gold",
      icon: "award",
      mode: "trio",
      value: s.trioPerfect,
      target: 15,
    },
    {
      id: "trio-regular",
      name: "Trio Regular",
      description: "Play the Daily Trio on 7 different days",
      category: "social",
      tier: "silver",
      icon: "calendar-check",
      mode: "trio",
      value: s.trioPlayed,
      target: 7,
    },

    /* ---------------- Passport ---------------- */
    {
      id: "first-stamp",
      name: "First Stamp",
      description: "Collect your first passport stamp",
      category: "passport",
      tier: "bronze",
      icon: "stamp",
      mode: null,
      value: stamps,
      target: 1,
    },
    {
      id: "stamp-collector",
      name: "Stamp Collector",
      description: "Collect 10 passport stamps",
      category: "passport",
      tier: "bronze",
      icon: "stamp",
      mode: null,
      value: stamps,
      target: 10,
    },
    {
      id: "frequent-flyer",
      name: "Frequent Flyer",
      description: "Collect 25 passport stamps",
      category: "passport",
      tier: "silver",
      icon: "plane",
      mode: null,
      value: stamps,
      target: 25,
    },
    {
      id: "globe-trotter",
      name: "Globe Trotter",
      description: "Collect 50 passport stamps",
      category: "passport",
      tier: "silver",
      icon: "globe",
      mode: null,
      value: stamps,
      target: 50,
    },
    {
      id: "passport-pro",
      name: "Passport Pro",
      description: "Collect 120 passport stamps",
      category: "passport",
      tier: "gold",
      icon: "medal",
      mode: null,
      value: stamps,
      target: 120,
    },
    {
      id: "world-collector",
      name: "World Collector",
      description: `Collect all ${COUNTRIES.length} passport stamps`,
      category: "passport",
      tier: "platinum",
      icon: "award",
      mode: null,
      value: stamps,
      target: COUNTRIES.length,
    },
    {
      id: "two-continents",
      name: "Two Continents",
      description: "Collect a stamp from 2 different regions",
      category: "passport",
      tier: "bronze",
      icon: "map",
      mode: null,
      value: regions,
      target: 2,
    },
    {
      id: "four-corners",
      name: "Four Corners",
      description: "Collect a stamp from 4 different regions",
      category: "passport",
      tier: "silver",
      icon: "binoculars",
      mode: null,
      value: regions,
      target: 4,
    },
    {
      id: "region-ranger",
      name: "Region Ranger",
      description: "Collect a stamp from all 5 regions",
      category: "passport",
      tier: "gold",
      icon: "map",
      mode: null,
      value: regions,
      target: 5,
    },
    {
      id: "region-complete",
      name: "Region Complete",
      description: "Stamp every country in one region",
      category: "passport",
      tier: "gold",
      icon: "tent",
      mode: null,
      value: closestRegion.stamped,
      target: closestRegion.total,
      progressNote: `Closest region: ${closestRegion.region}`,
    },

    /* ---------------- Milestones ---------------- */
    {
      id: "first-quest",
      name: "First Quest",
      description: "Finish your first game",
      category: "milestones",
      tier: "bronze",
      icon: "play",
      mode: "daily",
      value: s.gamesPlayed,
      target: 1,
    },
    {
      id: "seasoned-explorer",
      name: "Seasoned Explorer",
      description: "Finish 25 games in any mode",
      category: "milestones",
      tier: "silver",
      icon: "compass",
      mode: null,
      value: s.gamesPlayed,
      target: 25,
    },
    {
      id: "geoquest-veteran",
      name: "GeoQuest Veteran",
      description: "Finish 100 games in any mode",
      category: "milestones",
      tier: "gold",
      icon: "shield",
      mode: null,
      value: s.gamesPlayed,
      target: 100,
    },
    {
      id: "living-atlas",
      name: "Living Atlas",
      description: "Finish 250 games in any mode",
      category: "milestones",
      tier: "platinum",
      icon: "library",
      mode: null,
      value: s.gamesPlayed,
      target: 250,
    },
    {
      id: "mode-explorer",
      name: "Mode Explorer",
      description: "Play 4 different game modes",
      category: "milestones",
      tier: "bronze",
      icon: "layers",
      mode: null,
      value: modesPlayed,
      target: 4,
    },
    {
      id: "mode-hopper",
      name: "Mode Hopper",
      description: "Play 8 different game modes",
      category: "milestones",
      tier: "silver",
      icon: "waves",
      mode: null,
      value: modesPlayed,
      target: 8,
    },
    {
      id: "master-of-all-modes",
      name: "Master of All Modes",
      description: "Play all 12 game modes",
      category: "milestones",
      tier: "gold",
      icon: "wand",
      mode: null,
      value: modesPlayed,
      target: 12,
    },
    {
      id: "knowledge-bank",
      name: "Knowledge Bank",
      description: "Answer 100 questions correctly across all modes",
      category: "milestones",
      tier: "bronze",
      icon: "book-open",
      mode: null,
      value: s.totalCorrect,
      target: 100,
    },
    {
      id: "walking-encyclopedia",
      name: "Walking Encyclopedia",
      description: "Answer 500 questions correctly across all modes",
      category: "milestones",
      tier: "silver",
      icon: "library",
      mode: null,
      value: s.totalCorrect,
      target: 500,
    },
    {
      id: "geography-legend",
      name: "Geography Legend",
      description: "Answer 1,500 questions correctly across all modes",
      category: "milestones",
      tier: "gold",
      icon: "graduation-cap",
      mode: null,
      value: s.totalCorrect,
      target: 1500,
    },
  ];

  return defs.map(({ value, ...def }) => ({
    ...def,
    progress: Math.min(Math.max(value, 0), def.target),
    unlocked: value >= def.target,
  }));
}

/**
 * The locked badge the player is closest to earning: highest progress ratio,
 * breaking ties toward the smaller remaining amount. Badges with no progress
 * yet rank last so the recommendation always points at real momentum.
 */
export function nextBadge(badges: Badge[]): Badge | null {
  const locked = badges.filter((b) => !b.unlocked);
  if (locked.length === 0) return null;
  return [...locked].sort((a, b) => {
    const ratioDiff = b.progress / b.target - a.progress / a.target;
    if (ratioDiff !== 0) return ratioDiff;
    return a.target - a.progress - (b.target - b.progress);
  })[0] ?? null;
}

export function tierCounts(
  badges: Badge[],
): Array<{ tier: BadgeTier; label: string; unlocked: number; total: number }> {
  return BADGE_TIERS.map(({ id, label }) => {
    const inTier = badges.filter((b) => b.tier === id);
    return {
      tier: id,
      label,
      unlocked: inTier.filter((b) => b.unlocked).length,
      total: inTier.length,
    };
  });
}
