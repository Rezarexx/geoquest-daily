import { COUNTRIES, type Country } from "../data/countries";
import { OUTLINES } from "../data/outlines";

export type Mode =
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
  | "trio";
export type QuizMode = "flag" | "capital" | "outline" | "currency" | "language";

let memoryVisitorId = "";

export function safeStorageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeStorageRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // storage unavailable — nothing to remove
  }
}

function randomVisitorId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `v-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * The guest identity for this browser. Guests can play everything; their
 * progress lives under this id until they register (which claims it) or log
 * in and move it into an account.
 */
export function visitorId(): string {
  const key = "gq-visitor-id";
  const stored = safeStorageGet(key);
  if (stored && stored.length >= 8 && stored.length <= 64) return stored;
  if (!memoryVisitorId) memoryVisitorId = randomVisitorId();
  safeStorageSet(key, memoryVisitorId);
  return memoryVisitorId;
}

/**
 * Start a fresh, empty guest identity — used after guest progress has been
 * claimed by / moved into an account, so logging out returns to a clean
 * guest that is separate from the account.
 */
export function rotateGuestId(): string {
  memoryVisitorId = randomVisitorId();
  safeStorageSet("gq-visitor-id", memoryVisitorId);
  return memoryVisitorId;
}

export function newClientEventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `e-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

/** UTC date key YYYY-MM-DD — the daily country is the same worldwide. */
export function utcDateKey(d = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function msUntilNextUtcMidnight(now = new Date()): number {
  const next = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
  );
  return next - now.getTime();
}

export function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
}

// Deterministic RNG so the daily rotation never repeats within one full cycle,
// and so both duel players get identical challenge questions from one seed.
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DAILY_ORDER: Country[] = (() => {
  const rng = mulberry32(20261227);
  const arr = [...COUNTRIES];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    const other = arr[j];
    if (tmp && other) {
      arr[i] = other;
      arr[j] = tmp;
    }
  }
  return arr;
})();

export function dailyCountry(dateKey: string): Country {
  const day = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86400000);
  const idx = ((day % DAILY_ORDER.length) + DAILY_ORDER.length) % DAILY_ORDER.length;
  return DAILY_ORDER[idx] ?? COUNTRIES[0]!;
}

/**
 * Country of the Day: same deterministic rotation as the mystery country,
 * shifted by half the list so it never spoils today's mystery answer.
 */
export function countryOfDay(dateKey: string): Country {
  const day = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86400000);
  const idx =
    (((day + 97) % DAILY_ORDER.length) + DAILY_ORDER.length) % DAILY_ORDER.length;
  return DAILY_ORDER[idx] ?? COUNTRIES[0]!;
}

/** Stable numeric seed from a date key, for the Daily Trio. */
export function dateSeed(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailyNumber(dateKey: string): number {
  const epoch = Math.floor(Date.parse("2026-12-27T00:00:00Z") / 86400000);
  const day = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86400000);
  return day - epoch + 1;
}

/**
 * Uniform random in [0, 1) from the platform CSPRNG when available, so
 * question and answer-option order never follows a predictable sequence
 * (Math.random is only a fallback for very old engines).
 */
export function secureRandom(): number {
  try {
    if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return (buf[0] ?? 0) / 4294967296;
    }
  } catch {
    // fall through to Math.random
  }
  return Math.random();
}

export function shuffle<T>(arr: T[], rng: () => number = secureRandom): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    const other = out[j];
    if (tmp !== undefined && other !== undefined) {
      out[i] = other;
      out[j] = tmp;
    }
  }
  return out;
}

/**
 * Build a multiple-choice option list with the correct answer inserted at a
 * uniformly random position (every slot equally likely, chosen fresh for
 * every question) and the distractors shuffled around it. This is the one
 * place answer positions are decided, for every quiz mode.
 */
export function placeCorrectOption<T>(
  correct: T,
  distractorsList: T[],
  rng: () => number = secureRandom,
): T[] {
  const others = shuffle(distractorsList, rng);
  const position = Math.floor(rng() * (others.length + 1));
  others.splice(position, 0, correct);
  return others;
}

export function sampleCountries(n: number, pool: Country[] = COUNTRIES): Country[] {
  return shuffle(pool).slice(0, n);
}

/** Wrong-answer options, preferring the same subregion, then region. */
export function distractors(
  target: Country,
  n: number,
  pool: Country[] = COUNTRIES,
  rng: () => number = secureRandom,
): Country[] {
  const others = pool.filter((c) => c.code3 !== target.code3);
  const sameSub = shuffle(others.filter((c) => c.subregion === target.subregion), rng);
  const sameRegion = shuffle(
    others.filter(
      (c) => c.region === target.region && c.subregion !== target.subregion,
    ),
    rng,
  );
  const rest = shuffle(others.filter((c) => c.region !== target.region), rng);
  // Mix: mostly regional (harder), at least one from elsewhere when possible.
  const picked: Country[] = [];
  const queue = [...sameSub.slice(0, 2), ...sameRegion, ...sameSub.slice(2), ...rest];
  for (const c of queue) {
    if (picked.length >= n) break;
    if (!picked.some((p) => p.code3 === c.code3)) picked.push(c);
  }
  return picked;
}

export const OUTLINE_COUNTRIES = COUNTRIES.filter((c) => OUTLINES[c.code3]);

export function fmtNumber(n: number): string {
  return n.toLocaleString("en-US");
}

export function fmtPopulation(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)} billion`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} million`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} thousand`;
  return fmtNumber(n);
}

function bracket(value: number, steps: number[], unit: string): string {
  let lo = 0;
  for (const step of steps) {
    if (value < step) {
      return lo === 0
        ? `under ${fmtPopulation(step)}${unit}`
        : `between ${fmtPopulation(lo)} and ${fmtPopulation(step)}${unit}`;
    }
    lo = step;
  }
  return `over ${fmtPopulation(lo)}${unit}`;
}

export interface Clue {
  title: string;
  text: string;
  flag?: boolean;
}

export function cluesFor(c: Country): Clue[] {
  const hemisphere = `${c.lat >= 0 ? "Northern" : "Southern"} Hemisphere`;
  const neighborText =
    c.neighbors.length === 0
      ? "It shares no land border with any other country."
      : c.landlocked
        ? `It is landlocked and borders ${c.neighbors.length} ${c.neighbors.length === 1 ? "country" : "countries"}.`
        : `It borders ${c.neighbors.length} ${c.neighbors.length === 1 ? "country" : "countries"} by land.`;
  return [
    {
      title: "Region",
      text: `This country is in ${c.subregion || c.region} (${c.region}), in the ${hemisphere}.`,
    },
    {
      title: "Language",
      text: `Official language${c.languages.length > 1 ? "s" : ""}: ${c.languages.join(", ")}.`,
    },
    {
      title: "Currency",
      text: `People here pay with the ${c.currency}${c.currencySymbol ? ` (${c.currencySymbol})` : ""}.`,
    },
    {
      title: "Size",
      text: `Population is ${bracket(c.population, [100_000, 1_000_000, 5_000_000, 10_000_000, 25_000_000, 50_000_000, 100_000_000, 250_000_000], "")}, and its land area is ${bracket(c.area, [1_000, 10_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000], " km²")}.`,
    },
    {
      title: "Capital & borders",
      text: `Its capital starts with “${c.capital.charAt(0)}” and has ${c.capital.replace(/[^A-Za-zÀ-ÿ]/g, "").length} letters. ${neighborText}`,
    },
    { title: "Flag", text: "Here is its flag:", flag: true },
  ];
}

export function haversineKm(a: Country, b: Country): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** Distance in km from a tapped map point to a country's centre. */
export function haversineKmFrom(lat: number, lng: number, b: Country): number {
  const R = 6371;
  const dLat = ((b.lat - lat) * Math.PI) / 180;
  const dLng = ((b.lng - lng) * Math.PI) / 180;
  const la1 = (lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

/** World Map Pin scoring: 1000 points for a bullseye, fading with distance. */
export function pinPoints(km: number): number {
  return Math.round(1000 * Math.exp(-km / 1500));
}

/** Bearing from guess to target, degrees clockwise from north. */
export function bearingDeg(a: Country, b: Country): number {
  const la1 = (a.lat * Math.PI) / 180;
  const la2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(la2);
  const x =
    Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const COUNTRY_ALIASES: Record<string, string[]> = {
  USA: ["USA", "US", "U.S.A.", "America", "United States of America"],
  GBR: ["UK", "U.K.", "Britain", "Great Britain"],
  ARE: ["UAE", "U.A.E.", "Emirates"],
  COD: ["Congo Kinshasa", "Democratic Republic of Congo", "DRC"],
  COG: ["Congo Brazzaville", "Republic of Congo", "Congo Republic"],
  CZE: ["Czech Republic"],
  CIV: ["Côte d’Ivoire", "Cote d’Ivoire"],
  CPV: ["Cabo Verde"],
  TLS: ["East Timor"],
  SWZ: ["Swaziland"],
  MMR: ["Burma"],
  NLD: ["Holland"],
  PRK: ["DPRK", "Korea North"],
  KOR: ["Korea South", "Republic of Korea"],
  RUS: ["Russian Federation"],
  IRN: ["Persia"],
  SYR: ["Syrian Arab Republic"],
  LAO: ["Lao PDR"],
  VNM: ["Viet Nam"],
  BOL: ["Bolivia Plurinational State"],
  VEN: ["Venezuela Bolivarian Republic"],
  MDA: ["Republic of Moldova"],
  TZA: ["United Republic of Tanzania"],
  BRN: ["Brunei Darussalam"],
  FSM: ["Federated States of Micronesia"],
  STP: ["Sao Tome and Principe", "São Tomé e Príncipe"],
  TUR: ["Turkey", "Turkiye"],
  MKD: ["Macedonia"],
  KNA: ["St Kitts and Nevis", "Saint Kitts"],
  VCT: ["St Vincent and the Grenadines"],
  LCA: ["St Lucia"],
  ATG: ["Antigua"],
  TTO: ["Trinidad"],
  BIH: ["Bosnia", "Bosnia Herzegovina"],
  CAF: ["Central African Rep"],
  DOM: ["Dominican Rep"],
  GNQ: ["Equatorial Guinea Republic"],
  PNG: ["Papua New Guinea"],
  SLB: ["Solomon Is"],
  ZAF: ["RSA", "South Afrika"],
};

export function countrySearchTerms(c: Country): string[] {
  return [c.name, c.official, c.capital, c.code2, c.code3, ...(COUNTRY_ALIASES[c.code3] ?? [])];
}

export function countryMatchesQuery(c: Country, query: string): boolean {
  const q = normalizeName(query);
  if (!q) return true;
  return countrySearchTerms(c).some((term) => normalizeName(term).includes(q));
}

export function findCountryByExactName(query: string): Country | undefined {
  const q = normalizeName(query);
  if (!q) return undefined;
  return COUNTRIES.find((c) =>
    [c.name, c.official, ...(COUNTRY_ALIASES[c.code3] ?? [])].some(
      (term) => normalizeName(term) === q,
    ),
  );
}

export interface DailyRecord {
  dateKey: string;
  score: number;
  total: number;
  detail: string;
}

export function streaks(history: DailyRecord[], todayKey: string) {
  const uniqueByDate = new Map<string, DailyRecord>();
  for (const record of history) {
    if (!uniqueByDate.has(record.dateKey)) uniqueByDate.set(record.dateKey, record);
  }
  const uniqueHistory = [...uniqueByDate.values()];
  const played = new Set(uniqueHistory.map((h) => h.dateKey));
  const dayMs = 86400000;
  const today = Date.parse(`${todayKey}T00:00:00Z`);
  let current = 0;
  let cursor = played.has(todayKey) ? today : today - dayMs;
  while (played.has(utcDateKey(new Date(cursor)))) {
    current++;
    cursor -= dayMs;
  }
  let best = 0;
  let run = 0;
  let prev = -Infinity;
  for (const h of [...uniqueHistory].sort((a, b) => a.dateKey.localeCompare(b.dateKey))) {
    const t = Date.parse(`${h.dateKey}T00:00:00Z`);
    run = t - prev === dayMs ? run + 1 : 1;
    prev = t;
    best = Math.max(best, run);
  }
  const wins = uniqueHistory.filter((h) => h.score > 0).length;
  return { current, best, played: uniqueHistory.length, wins };
}

export function rankFor(score: number, total: number): string {
  const ratio = total === 0 ? 0 : score / total;
  if (ratio >= 0.95) return "S";
  if (ratio >= 0.8) return "A";
  if (ratio >= 0.6) return "B";
  if (ratio >= 0.4) return "C";
  return "D";
}

/* ------------------------------------------------------------------ */
/* Mixed questions — shared by Challenge a Friend and Time Attack.     */
/* ------------------------------------------------------------------ */

export type MixedKind = "flag" | "capital" | "outline" | "higherlower";

export interface MixedQuestion {
  kind: MixedKind;
  /** The country the question is about (for higher/lower: the correct pick). */
  target: Country;
  /** Multiple-choice options for flag/capital/outline. */
  options: Country[];
  /** Higher/lower only: the other country shown beside the target. */
  rival?: Country;
  /** Higher/lower only: which figure is compared. */
  metric?: "population" | "area";
}

export const MIXED_KIND_LABEL: Record<MixedKind, string> = {
  flag: "Flag",
  capital: "Capital",
  outline: "Outline",
  higherlower: "Higher or Lower",
};

/**
 * Build `count` mixed questions deterministically from a seed, so a duel's
 * creator and challenger face the same questions (same kinds, targets and
 * distractor sets). The ORDER of the answer options is deliberately not
 * seeded: it is shuffled fresh on every play, so neither player can learn
 * or predict where the correct answer sits. Kinds rotate through all four
 * types (shuffled once) so a 5-question duel always mixes flag, capital,
 * outline and higher-or-lower.
 */
export function buildMixedQuestions(seed: number, count: number): MixedQuestion[] {
  const rng = mulberry32(seed);
  const kinds: MixedKind[] = [];
  while (kinds.length < count) {
    kinds.push(...shuffle<MixedKind>(["flag", "capital", "outline", "higherlower"], rng));
  }
  const usedTargets = new Set<string>();
  const questions: MixedQuestion[] = [];
  for (let i = 0; i < count; i++) {
    const kind = kinds[i] ?? "flag";
    const pool = kind === "outline" ? OUTLINE_COUNTRIES : COUNTRIES;
    let target = pool[Math.floor(rng() * pool.length)] ?? COUNTRIES[0]!;
    for (let tries = 0; tries < 40 && usedTargets.has(target.code3); tries++) {
      target = pool[Math.floor(rng() * pool.length)] ?? target;
    }
    usedTargets.add(target.code3);
    if (kind === "higherlower") {
      const metric = rng() < 0.5 ? "population" : "area";
      const value = (c: Country) => (metric === "population" ? c.population : c.area);
      // Pick an unused rival clearly above or below, then make the bigger
      // one the target. Searching the whole shuffled pool avoids a close or
      // repeated fallback question.
      const candidates = shuffle(
        COUNTRIES.filter((c) => !usedTargets.has(c.code3)),
        rng,
      );
      const rival =
        candidates.find((c) => {
          const ratio = value(c) / value(target);
          return ratio > 1.15 || ratio < 0.87;
        }) ??
        candidates
          .filter((c) => value(c) !== value(target))
          .sort(
            (a, b) =>
              Math.abs(Math.log(value(b) / value(target))) -
              Math.abs(Math.log(value(a) / value(target))),
          )[0] ??
        candidates[0] ??
        COUNTRIES.find((c) => c.code3 !== target.code3) ??
        target;
      const bigger = value(target) >= value(rival) ? target : rival;
      const smaller = bigger === target ? rival : target;
      usedTargets.add(smaller.code3);
      questions.push({
        kind,
        target: bigger,
        rival: smaller,
        metric,
        options: placeCorrectOption(bigger, [smaller]),
      });
    } else {
      questions.push({
        kind,
        target,
        options: placeCorrectOption(target, distractors(target, 3, pool, rng)),
      });
    }
  }
  return questions;
}

export function mixedQuestionText(q: MixedQuestion): string {
  switch (q.kind) {
    case "flag":
      return "Which country does this flag belong to?";
    case "capital":
      return `What is the capital of ${q.target.name}?`;
    case "outline":
      return "Which country has this outline?";
    case "higherlower":
      return q.metric === "population"
        ? "Which country has more people?"
        : "Which country is bigger by land area?";
  }
}

export function mixedExplanation(q: MixedQuestion): string {
  if (q.kind === "capital")
    return `${q.target.capital} is the capital of ${q.target.name} (${q.target.subregion}).`;
  if (q.kind === "higherlower" && q.rival) {
    const fmt = (c: Country) =>
      q.metric === "population"
        ? `${fmtPopulation(c.population)} people`
        : `${fmtNumber(c.area)} km²`;
    return `${q.target.name} (${fmt(q.target)}) beats ${q.rival.name} (${fmt(q.rival)}).`;
  }
  return `${q.target.name} — capital ${q.target.capital}, ${q.target.subregion}, population ${fmtPopulation(q.target.population)}.`;
}

export async function shareText(
  text: string,
): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Share unavailable for another reason — fall through to copy.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}

/**
 * The Daily Trio: three short challenges (flag, capital, higher-or-lower),
 * the same questions for every player on the same UTC date, with the answer
 * options shuffled fresh per play so positions follow no fixed pattern.
 * Today's mystery country is excluded so the trio can never spoil the
 * Daily answer.
 */
export function buildDailyTrio(dateKey: string): MixedQuestion[] {
  const rng = mulberry32(dateSeed(dateKey));
  const mystery = dailyCountry(dateKey);
  const pool = COUNTRIES.filter((c) => c.code3 !== mystery.code3);
  const pickTarget = (used: Set<string>): Country => {
    let target = pool[Math.floor(rng() * pool.length)] ?? pool[0]!;
    for (let tries = 0; tries < 60 && used.has(target.code3); tries++) {
      target = pool[Math.floor(rng() * pool.length)] ?? target;
    }
    used.add(target.code3);
    return target;
  };
  const used = new Set<string>();
  const questions: MixedQuestion[] = [];
  for (const kind of ["flag", "capital"] as const) {
    const target = pickTarget(used);
    questions.push({
      kind,
      target,
      options: placeCorrectOption(target, distractors(target, 3, pool, rng)),
    });
  }
  const metric = rng() < 0.5 ? "population" : "area";
  const value = (c: Country) => (metric === "population" ? c.population : c.area);
  const a = pickTarget(used);
  const candidates = shuffle(
    pool.filter((c) => !used.has(c.code3)),
    rng,
  );
  const b =
    candidates.find((c) => {
      const ratio = value(c) / value(a);
      return ratio > 1.15 || ratio < 0.87;
    }) ??
    candidates
      .filter((c) => value(c) !== value(a))
      .sort(
        (x, y) =>
          Math.abs(Math.log(value(y) / value(a))) -
          Math.abs(Math.log(value(x) / value(a))),
      )[0] ??
    candidates[0] ??
    a;
  used.add(b.code3);
  const bigger = value(a) >= value(b) ? a : b;
  const smaller = bigger === a ? b : a;
  questions.push({
    kind: "higherlower",
    target: bigger,
    rival: smaller,
    metric,
    options: placeCorrectOption(bigger, [smaller]),
  });
  return questions;
}

/** Saved login session token, sent with registered-only mode results so the
 * server can derive the account identity from the session. */
export function sessionToken(): string | undefined {
  return safeStorageGet("gq-session-token") ?? undefined;
}
