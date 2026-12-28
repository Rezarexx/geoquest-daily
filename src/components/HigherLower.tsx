import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Flame,
  RotateCcw,
  Ruler,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { api } from "../api";
import { COUNTRIES, type Country } from "../data/countries";
import { fmtNumber, fmtPopulation, newClientEventId, shuffle, utcDateKey,
  sessionToken,
} from "../lib/game";
import {
  AdSlot,
  FlagImg,
  GameTimer,
  SaveNotice,
  ShareButtons,
  StampNotice,
  useCountdownTimer,
} from "./ui";

type Metric = "population" | "area";

const METRICS: Record<
  Metric,
  { title: string; question: string; value: (c: Country) => number; format: (c: Country) => string }
> = {
  population: {
    title: "Population",
    question: "Which country has more people?",
    value: (c) => c.population,
    format: (c) => `${fmtPopulation(c.population)} people`,
  },
  area: {
    title: "Land area",
    question: "Which country is bigger?",
    value: (c) => c.area,
    format: (c) => `${fmtNumber(c.area)} km²`,
  },
};

function randomCountry(exclude: Set<string>): Country | null {
  const pool = COUNTRIES.filter((c) => !exclude.has(c.code3));
  return shuffle(pool)[0] ?? null;
}

/** Challenger whose value differs enough from the current country to be fair. */
function challengerFor(current: Country, metric: Metric, used: Set<string>): Country | null {
  const value = METRICS[metric].value;
  const pool = shuffle(
    COUNTRIES.filter((c) => !used.has(c.code3) && value(c) !== value(current)),
  );
  return (
    pool.find((c) => {
      const ratio = value(c) / value(current);
      return ratio > 1.08 || ratio < 0.92;
    }) ??
    pool.sort(
      (a, b) =>
        Math.abs(Math.log(value(b) / value(current))) -
        Math.abs(Math.log(value(a) / value(current))),
    )[0] ??
    null
  );
}

export function HigherLower({
  visitorId,
  best,
  stamps,
  onExit,
}: {
  visitorId: string;
  best: number | null;
  stamps: Set<string>;
  onExit: () => void;
}) {
  const [metric, setMetric] = useState<Metric | null>(null);
  const [current, setCurrent] = useState<Country | null>(null);
  const [challenger, setChallenger] = useState<Country | null>(null);
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<"pick" | "guess" | "reveal" | "over">("pick");
  const [lastCorrect, setLastCorrect] = useState<boolean | null>(null);
  const [earned, setEarned] = useState<string[]>([]);
  const usedRef = useRef<Set<string>>(new Set());
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();
  const [session, setSession] = useState(0);
  // 90s per run: each call is quick, but the streak needs room to grow.
  const timer = useCountdownTimer(
    90 * 1000,
    phase === "guess" || phase === "reveal",
    session,
    () => {
      if ((phase === "guess" || phase === "reveal") && metric) {
        if (!recordedRef.current && !record.isPending) {
          record.mutate({ score, metric, stampCodes: earned });
        }
        setPhase("over");
      }
    },
  );

  const record = useMutation({
    mutationFn: (args: { score: number; metric: Metric; stampCodes: string[] }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode: "higherlower",
        dateKey: utcDateKey(),
        score: args.score,
        total: args.score,
        detail: args.metric,
        stampCodes: args.stampCodes,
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

  function start(m: Metric) {
    const used = new Set<string>();
    const first = randomCountry(used);
    if (!first) return;
    used.add(first.code3);
    const next = challengerFor(first, m, used);
    if (!next) return;
    used.add(next.code3);
    usedRef.current = used;
    recordedRef.current = false;
    eventIdRef.current = newClientEventId();
    setSaveError("");
    ownedBeforeRef.current = stamps;
    setEarned([]);
    setMetric(m);
    setCurrent(first);
    setChallenger(next);
    setScore(0);
    setLastCorrect(null);
    setSession((s) => s + 1);
    setPhase("guess");
  }

  function guess(higher: boolean) {
    if (!metric || !current || !challenger || phase !== "guess") return;
    const correct =
      METRICS[metric].value(challenger) > METRICS[metric].value(current)
        ? higher
        : !higher;
    setLastCorrect(correct);
    setPhase("reveal");
    if (correct) {
      setScore((s) => s + 1);
      setEarned((e) => [...e, challenger.code3]);
    } else if (!recordedRef.current && !record.isPending) {
      record.mutate({ score, metric, stampCodes: earned });
    }
  }

  function advance() {
    if (!metric || !challenger) return;
    if (!lastCorrect) {
      setPhase("over");
      return;
    }
    const next = challengerFor(challenger, metric, usedRef.current);
    if (!next) {
      // Every country has been used — a perfect world tour.
      if (!recordedRef.current && !record.isPending) {
        record.mutate({ score, metric, stampCodes: earned });
      }
      setPhase("over");
      return;
    }
    usedRef.current.add(next.code3);
    setCurrent(challenger);
    setChallenger(next);
    setLastCorrect(null);
    setPhase("guess");
  }

  if (phase === "pick" || !metric || !current || !challenger) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
          Higher or Lower
        </h1>
        <p className="mt-1 text-[var(--dim)]">
          One wrong call ends the run — and the clock gives you 1:30. How long can your streak survive?
          {best !== null ? ` Personal best: ${best}.` : ""}
        </p>
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(Object.keys(METRICS) as Metric[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => start(m)}
              className="rounded-[var(--radius)] bg-[var(--surface)] px-5 py-6 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
            >
              {m === "population" ? (
                <Users size={32} className="text-[var(--teal)]" aria-hidden />
              ) : (
                <Ruler size={32} className="text-[var(--teal)]" aria-hidden />
              )}
              <span className="mt-3 block text-xl font-black text-[var(--text)]">
                {METRICS[m].title}
              </span>
              <span className="mt-1 block font-semibold text-[var(--dim)]">
                {METRICS[m].question}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-6">
          <AdSlot />
        </div>
      </div>
    );
  }

  if (phase === "over") {
    const isBest = best === null || score > best;
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Trophy size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
            Streak of {score}
          </h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">
            {METRICS[metric].title} ·{" "}
            {isBest
              ? "new personal best!"
              : best !== null
                ? `personal best ${best}`
                : ""}
          </p>
          <p className="mt-3 flex justify-center">
            <GameTimer remainingMs={timer.remainingMs} label={timer.expired ? "Time's up" : "Time left"} />
          </p>
          <div className="mx-auto mt-5 max-w-md text-left">
            <StampNotice earnedCodes={earned} ownedBefore={ownedBeforeRef.current} />
          </div>
          <SaveNotice
            error={saveError}
            saving={record.isPending}
            onRetry={() => record.mutate({ score, metric, stampCodes: earned })}
          />
          <div className="mt-6 flex justify-center">
            <ShareButtons
              text={`GeoQuest Higher or Lower (${METRICS[metric].title}): I survived ${score} rounds. Can you beat it?`}
              card={{
                title: `Higher or Lower · ${METRICS[metric].title}`,
                headline: `Streak of ${score}`,
                subheadline: METRICS[metric].question,
                stats: [
                  { label: "Rounds", value: String(score) },
                  { label: "Personal best", value: String(Math.max(best ?? 0, score)) },
                  { label: "Metric", value: METRICS[metric].title },
                ],
                visual: { kind: "flag", country: current, label: current.name },
                cta: "How long can you survive?",
              }}
            />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => start(metric)}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <RotateCcw size={18} aria-hidden /> Play again
            </button>
            <button
              type="button"
              onClick={() => setPhase("pick")}
              className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)]"
            >
              Change metric
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-full px-6 py-3 font-black text-[var(--dim)]"
            >
              All game modes
            </button>
          </div>
        </div>
        <div className="mt-6">
          <AdSlot />
        </div>
      </div>
    );
  }

  const meta = METRICS[metric];
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
            Higher or Lower
          </h1>
          <p className="text-[var(--dim)]">{meta.question}</p>
        </div>
        <span className="flex shrink-0 flex-wrap justify-end gap-2">
          <GameTimer remainingMs={timer.remainingMs} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
            <Flame size={17} className="text-[var(--accent)]" aria-hidden /> Streak {score}
            {best !== null ? ` · best ${best}` : ""}
          </span>
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[var(--radius)] bg-[var(--navy)] px-5 py-6 text-center">
          <FlagImg country={current} decorative className="mx-auto h-24 w-36 shadow-lg" />
          <p className="mt-3 text-2xl font-black text-white dark:text-[#0b2a4a]">
            {current.name}
          </p>
          <p className="mt-1 text-lg font-bold text-white/80 dark:text-[#0b2a4a]/80">
            {meta.format(current)}
          </p>
        </div>
        <div
          key={challenger.code3}
          className="gq-rise rounded-[var(--radius)] bg-[var(--surface)] px-5 py-6 text-center ring-1 ring-[var(--border)]"
        >
          <FlagImg country={challenger} decorative className="mx-auto h-24 w-36 shadow" />
          <p className="mt-3 text-2xl font-black text-[var(--text)]">{challenger.name}</p>
          {phase === "reveal" ? (
            <p
              className={`mt-1 inline-flex items-center gap-1.5 text-lg font-black ${
                lastCorrect ? "text-[var(--green)]" : "text-[var(--red)]"
              }`}
              role="status"
            >
              {lastCorrect ? (
                <Check size={20} aria-hidden />
              ) : (
                <X size={20} aria-hidden />
              )}
              {meta.format(challenger)}
            </p>
          ) : (
            <p className="mt-1 text-lg font-bold text-[var(--dim)]">
              {metric === "population" ? "How many people?" : "How big is it?"}
            </p>
          )}
        </div>
      </div>

      {phase === "guess" ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => guess(true)}
            aria-label={`${challenger.name} has higher ${meta.title.toLowerCase()} than ${current.name}`}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--teal)] py-4 text-lg font-black text-[#042f2f] dark:text-[#042f2f] transition hover:brightness-110"
          >
            <ArrowUp size={22} aria-hidden /> Higher
          </button>
          <button
            type="button"
            onClick={() => guess(false)}
            aria-label={`${challenger.name} has lower ${meta.title.toLowerCase()} than ${current.name}`}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-4 text-lg font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            <ArrowDown size={22} aria-hidden /> Lower
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={advance}
          className="mt-4 w-full rounded-full bg-[var(--accent)] py-4 text-lg font-black text-[var(--on-accent)] transition hover:brightness-110"
        >
          {lastCorrect ? `Correct! Streak ${score} — next country` : "See my result"}
        </button>
      )}
    </div>
  );
}
