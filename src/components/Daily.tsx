import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUp,
  Check,
  Coins,
  Flag as FlagIcon,
  Flame,
  Languages,
  Lightbulb,
  MapPin,
  Ruler,
  Search,
  Timer,
  X,
} from "lucide-react";
import { api } from "../api";
import { COUNTRIES, COUNTRY_BY_NAME, type Country } from "../data/countries";
import {
  bearingDeg,
  cluesFor,
  countryMatchesQuery,
  dailyCountry,
  dailyNumber,
  fmtCountdown,
  fmtNumber,
  haversineKm,
  findCountryByExactName,
  msUntilNextUtcMidnight,
  newClientEventId,
  normalizeName,
  safeStorageGet,
  safeStorageSet,
  sessionToken,
} from "../lib/game";
import {
  AdSlot,
  CountryReveal,
  FlagImg,
  GameTimer,
  SaveNotice,
  ShareButtons,
  StampNotice,
  useCountdownTimer,
} from "./ui";

const MAX_GUESSES = 6;
const SCORES = [100, 85, 70, 55, 40, 25];
const CLUE_ICONS = [MapPin, Languages, Coins, Ruler, Lightbulb, FlagIcon];

interface DailyState {
  guesses: string[];
  revealed: number;
  status: "playing" | "won" | "lost";
}

function loadState(vid: string, dateKey: string, target: Country): DailyState {
  try {
    const raw =
      safeStorageGet(`gq-daily-${vid}-${dateKey}`) ??
      safeStorageGet(`gq-daily-${dateKey}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DailyState>;
      const guesses = Array.isArray(parsed.guesses)
        ? [...new Set(parsed.guesses.filter((name) => COUNTRY_BY_NAME.has(name)))].slice(0, MAX_GUESSES)
        : [];
      const revealed = Math.min(
        MAX_GUESSES,
        Math.max(1, Math.floor(parsed.revealed ?? 1), Math.min(MAX_GUESSES, guesses.length + 1)),
      );
      const won = guesses[guesses.length - 1] === target.name;
      const status = won
        ? "won"
        : parsed.status === "lost" || guesses.length >= MAX_GUESSES
          ? "lost"
          : "playing";
      return { guesses, revealed: status === "lost" ? MAX_GUESSES : revealed, status };
    }
  } catch {
    // corrupted local state — start fresh
  }
  return { guesses: [], revealed: 1, status: "playing" };
}

export function Daily({
  dateKey,
  todayRecord,
  visitorId,
  streak,
  stamps,
  onPlayModes,
}: {
  dateKey: string;
  todayRecord: { score: number; total: number; detail: string } | null;
  visitorId: string;
  streak: number;
  stamps: Set<string>;
  onPlayModes: () => void;
}) {
  const target = useMemo(() => dailyCountry(dateKey), [dateKey]);
  const clues = useMemo(() => cluesFor(target), [target]);
  const [state, setState] = useState<DailyState>(() => {
    const local = loadState(visitorId, dateKey, target);
    if (todayRecord && local.status === "playing") {
      return {
        guesses: local.guesses,
        revealed: MAX_GUESSES,
        status: todayRecord.score > 0 ? "won" : "lost",
      };
    }
    return local;
  });
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);
  const [countdown, setCountdown] = useState(() => msUntilNextUtcMidnight());
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();
  // 5:00 limit — six clues and typed guesses need thinking time. A game
  // restored already-finished never starts it (no fake timer). On expiry the
  // day ends as a loss with the guesses made so far.
  const timer = useCountdownTimer(
    5 * 60 * 1000,
    state.status === "playing",
    `${visitorId}-${dateKey}`,
    () => {
      if (state.status === "playing") {
        save({ guesses: state.guesses, revealed: MAX_GUESSES, status: "lost" });
      }
    },
  );

  useEffect(() => {
    const t = setInterval(() => setCountdown(msUntilNextUtcMidnight()), 1000);
    return () => clearInterval(t);
  }, []);

  const record = useMutation({
    mutationFn: (args: { score: number }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode: "daily",
        dateKey,
        score: args.score,
        total: 100,
        detail: target.name,
        stampCodes: args.score > 0 ? [target.code3] : [],
        clientEventId: eventIdRef.current,
      }),
    onSuccess: () => {
      recordedRef.current = true;
      setSaveError("");
      queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: () =>
      setSaveError("Your result could not be saved — check your connection and retry."),
  });

  const localScore =
    state.status === "won"
      ? (SCORES[Math.min(state.revealed, MAX_GUESSES) - 1] ?? 25)
      : 0;
  const score = todayRecord?.score ?? localScore;

  // Record once when the game ends (also covers a finished game restored
  // from local storage whose save never reached the server).
  useEffect(() => {
    if (state.guesses.length === 0 && state.status === "playing") {
      ownedBeforeRef.current = stamps;
    }
  }, [stamps, state.guesses.length, state.status]);

  useEffect(() => {
    if (todayRecord && state.status === "playing") {
      setState((current) => ({
        guesses: current.guesses,
        revealed: MAX_GUESSES,
        status: todayRecord.score > 0 ? "won" : "lost",
      }));
    }
  }, [todayRecord, state.status]);

  useEffect(() => {
    if (state.status !== "playing" && !todayRecord && !recordedRef.current && !record.isPending) {
      record.mutate({ score: localScore });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status, todayRecord]);

  function save(next: DailyState) {
    setState(next);
    safeStorageSet(`gq-daily-${visitorId}-${dateKey}`, JSON.stringify(next));
  }

  const suggestions = useMemo(() => {
    const q = normalizeName(input);
    if (q.length < 2 || state.status !== "playing") return [];
    return COUNTRIES.filter(
      (c) => countryMatchesQuery(c, input) && !state.guesses.includes(c.name),
    )
      .sort((a, b) => {
        const aStarts = normalizeName(a.name).startsWith(q) ? 0 : 1;
        const bStarts = normalizeName(b.name).startsWith(q) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, 6);
  }, [input, state.guesses, state.status]);

  function guess(country: Country) {
    if (state.status !== "playing") return;
    if (state.guesses.includes(country.name)) {
      setError(`You already guessed ${country.name}.`);
      return;
    }
    setError("");
    setInput("");
    const guesses = [...state.guesses, country.name];
    if (country.code3 === target.code3) {
      save({ guesses, revealed: state.revealed, status: "won" });
      return;
    }
    setShake((s) => s + 1);
    if (guesses.length >= MAX_GUESSES) {
      save({ guesses, revealed: MAX_GUESSES, status: "lost" });
    } else {
      save({
        guesses,
        revealed: Math.min(MAX_GUESSES, state.revealed + 1),
        status: "playing",
      });
    }
  }

  function submitInput() {
    const pick = findCountryByExactName(input);
    if (!pick) {
      setError("Pick a country from the list — check the spelling.");
      return;
    }
    guess(pick);
  }

  const squares = Array.from({ length: MAX_GUESSES }, (_, i) => {
    const g = state.guesses[i];
    if (!g) return "⬜";
    return g === target.name ? "🟩" : "🟥";
  }).join("");
  const shareText = `GeoQuest Daily #${dailyNumber(dateKey)} — ${
    state.status === "won"
      ? state.guesses.length
        ? `found it in ${state.guesses.length}/6 guesses (${score} pts)`
        : `solved it (${score} pts)`
      : "didn't find it today"
  }\n${squares}\nOne mystery country, six clues, every day.`;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold tracking-wide text-[var(--accent)] uppercase">
            Daily #{dailyNumber(dateKey)} · {dateKey} (UTC)
          </p>
          <h1 className="text-3xl font-black tracking-tight text-[var(--text)] sm:text-4xl">
            Today&apos;s Mystery Country
          </h1>
          <p className="mt-1 text-[var(--dim)]">
            Six clues, six guesses, 5:00 on the clock. Every wrong guess reveals the next clue.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(state.status === "playing" || timer.started) && (
            <GameTimer remainingMs={timer.remainingMs} />
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
            <Flame size={18} className="text-[var(--accent)]" aria-hidden />
            {streak} day{streak === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold text-[var(--text)] ring-1 ring-[var(--border)]">
            <Timer size={18} className="text-[var(--teal)]" aria-hidden />
            Next in {fmtCountdown(countdown)}
          </span>
        </div>
      </div>

      {/* Guess progress */}
      <div className="mt-5 flex items-center gap-2" aria-label="Guesses used">
        {Array.from({ length: MAX_GUESSES }, (_, i) => {
          const g = state.guesses[i];
          const cls = !g
            ? "bg-[var(--border)]"
            : g === target.name
              ? "bg-[var(--green)]"
              : "bg-[var(--red)]";
          return <span key={i} className={`h-2.5 flex-1 rounded-full ${cls}`} />;
        })}
        <span className="ml-1 text-sm font-bold text-[var(--dim)]">
          {state.guesses.length}/{MAX_GUESSES}
        </span>
      </div>

      {/* Clues */}
      <ol className="mt-4 space-y-2.5">
        {clues.map((clue, i) => {
          const Icon = CLUE_ICONS[i] ?? Lightbulb;
          const open = i < state.revealed || state.status !== "playing";
          return (
            <li
              key={clue.title}
              className={`flex items-start gap-3 rounded-[var(--radius)] px-4 py-3 ring-1 ${
                open
                  ? "gq-rise bg-[var(--surface)] ring-[var(--border)]"
                  : "bg-[var(--surface-alt)] ring-transparent"
              }`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                  open
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--border)] text-[var(--dim)]"
                }`}
              >
                <Icon size={18} aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-black tracking-wide text-[var(--dim)] uppercase">
                  Clue {i + 1} · {clue.title}
                </p>
                {open ? (
                  clue.flag ? (
                    <div className="mt-1.5 flex items-center gap-3">
                      <FlagImg country={target} decorative className="h-14 w-[84px]" />
                      <span className="text-[15px] font-semibold text-[var(--text)]">
                        {clue.text.replace(":", "")} — whose is it?
                      </span>
                    </div>
                  ) : (
                    <p className="text-[15px] font-semibold text-[var(--text)]">
                      {clue.text}
                    </p>
                  )
                ) : (
                  <p className="text-[15px] font-semibold text-[var(--dim)]">
                    Locked — guess wrong or reveal it below.
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {/* Guess history */}
      {state.guesses.length > 0 && (
        <ul className="mt-4 space-y-2" aria-label="Your guesses">
          {state.guesses.map((name) => {
            const g = COUNTRY_BY_NAME.get(name);
            if (!g) return null;
            const correct = g.code3 === target.code3;
            const dist = haversineKm(g, target);
            const proximity = correct
              ? 100
              : Math.max(1, Math.round(100 - (dist / 20015) * 100));
            return (
              <li
                key={name}
                className={`flex items-center gap-3 rounded-[var(--radius)] px-4 py-2.5 ring-1 ${
                  correct
                    ? "bg-[var(--green)]/15 ring-[var(--green)]"
                    : "bg-[var(--surface)] ring-[var(--border)]"
                }`}
              >
                <FlagImg country={g} decorative className="h-7 w-[42px] shrink-0" />
                <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                  {g.name}
                </span>
                {correct ? (
                  <span className="inline-flex items-center gap-1 font-black text-[var(--green)]">
                    <Check size={18} aria-hidden /> Correct!
                  </span>
                ) : (
                  <>
                    <span className="hidden text-sm font-semibold text-[var(--dim)] sm:inline">
                      {g.region === target.region ? "Same region" : "Different region"}
                    </span>
                    <span className="text-sm font-bold text-[var(--text)]">
                      {fmtNumber(dist)} km
                    </span>
                    <ArrowUp
                      size={18}
                      aria-label={`Direction to the mystery country: ${Math.round(bearingDeg(g, target))} degrees`}
                      className="shrink-0 text-[var(--accent)]"
                      style={{ transform: `rotate(${bearingDeg(g, target)}deg)` }}
                    />
                    <span className="w-12 text-right text-sm font-black text-[var(--teal)]">
                      {proximity}%
                    </span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Input / result */}
      {state.status === "playing" ? (
        <div key={shake} className={shake ? "gq-shake" : ""}>
          <form
            className="relative mt-5"
            onSubmit={(e) => {
              e.preventDefault();
              submitInput();
            }}
          >
            <label htmlFor="daily-guess" className="sr-only">
              Guess the mystery country
            </label>
            <Search
              size={20}
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--dim)]"
            />
            <input
              id="daily-guess"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setError("");
              }}
              placeholder="Type a country name…"
              autoComplete="off"
              className="w-full rounded-full bg-[var(--surface)] py-3.5 pr-28 pl-12 text-base font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
            />
            <button
              type="submit"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-full bg-[var(--accent)] px-5 py-2.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              Guess
            </button>
            {suggestions.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-[var(--radius)] bg-[var(--surface)] shadow-xl ring-1 ring-[var(--border)]">
                {suggestions.map((c) => (
                  <li key={c.code3}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
                      onClick={() => guess(c)}
                    >
                      <FlagImg country={c} decorative className="h-6 w-9 shrink-0" />
                      {c.name}
                      <span className="ml-auto text-sm text-[var(--dim)]">{c.region}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>
          {error && (
            <p role="alert" className="mt-2 font-semibold text-[var(--red)]">
              {error}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {state.revealed < MAX_GUESSES && (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2 font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition hover:bg-[var(--surface-alt)]"
                onClick={() =>
                  save({ ...state, revealed: Math.min(MAX_GUESSES, state.revealed + 1) })
                }
              >
                <Lightbulb size={17} aria-hidden /> Reveal next clue (lower score)
              </button>
            )}
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 font-bold text-[var(--dim)] transition hover:text-[var(--red)]"
              onClick={() => save({ ...state, revealed: MAX_GUESSES, status: "lost" })}
            >
              <X size={17} aria-hidden /> Give up
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div
            role="status"
            className={`rounded-[var(--radius)] px-5 py-4 text-center ring-1 ${
              state.status === "won"
                ? "bg-[var(--green)]/15 ring-[var(--green)]"
                : "bg-[var(--red)]/10 ring-[var(--red)]"
            }`}
          >
            <p className="text-2xl font-black text-[var(--text)]">
              {state.status === "won"
                ? `You found ${target.name}! +${score} points`
                : `It was ${target.name}.`}
            </p>
            <p className="mt-1 font-semibold text-[var(--dim)]">
              {state.status === "won"
                ? `Solved in ${state.guesses.length} of 6 guesses. `
                : "Better luck tomorrow. "}
              Next mystery country in {fmtCountdown(countdown)}.
            </p>
            <p className="mt-2 text-xl tracking-[0.3em]" aria-hidden>
              {squares}
            </p>
            {timer.started && (
              <p className="mt-3 flex justify-center">
                <GameTimer remainingMs={timer.remainingMs} label={timer.expired ? "Time's up" : "Time left"} />
              </p>
            )}
          </div>
          <CountryReveal country={target} />
          {state.status === "won" && (
            <StampNotice
              earnedCodes={[target.code3]}
              ownedBefore={ownedBeforeRef.current}
            />
          )}
          <SaveNotice
            error={saveError}
            saving={record.isPending}
            onRetry={() => record.mutate({ score: localScore })}
          />
          <ShareButtons
            text={shareText}
            card={{
              title: `Daily #${dailyNumber(dateKey)} · ${dateKey}`,
              headline:
                state.status === "won"
                  ? state.guesses.length
                    ? `Found it in ${state.guesses.length}/6`
                    : "Mystery solved!"
                  : "It got away today",
              subheadline: "One mystery country. Six clues. No spoilers.",
              stats: [
                { label: "Points", value: String(score) },
                { label: "Day streak", value: String(streak) },
                {
                  label: "Guesses",
                  value: state.guesses.length ? `${state.guesses.length}/6` : "—",
                },
              ],
              squares,
              visual: { kind: "world" },
              cta: "Can you find today's country?",
            }}
          />
          <button
            type="button"
            onClick={onPlayModes}
            className="w-full rounded-full bg-[var(--navy)] py-3.5 font-black text-white transition hover:brightness-125 dark:text-[#0b2a4a]"
          >
            Keep playing — flag, capital &amp; outline quizzes
          </button>
        </div>
      )}

      <div className="mt-8">
        <AdSlot />
      </div>
    </div>
  );
}
