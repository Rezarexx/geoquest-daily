import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Flame, RotateCcw, Trophy, X } from "lucide-react";
import { api } from "../api";
import { COUNTRIES, COUNTRY_BY_CODE3, type Country } from "../data/countries";
import {
  OUTLINE_COUNTRIES,
  distractors,
  fmtPopulation,
  newClientEventId,
  placeCorrectOption,
  rankFor,
  sampleCountries,
  shuffle,
  utcDateKey,
  type QuizMode,
  sessionToken,
} from "../lib/game";
import {
  AdSlot,
  FlagImg,
  GameTimer,
  OutlineSvg,
  SaveNotice,
  ShareButtons,
  StampNotice,
  useCountdownTimer,
} from "./ui";

const QUESTIONS = 10;
// Time limit per 10-question session, matched to difficulty: flags are
// recognised at a glance, capitals need recall, outlines/currencies/
// languages need the most thinking.
const TIME_LIMIT_MS: Record<QuizMode, number> = {
  flag: 90 * 1000,
  capital: 120 * 1000,
  outline: 150 * 1000,
  currency: 150 * 1000,
  language: 150 * 1000,
};

const MODE_META: Record<
  QuizMode,
  { title: string; blurb: string; question: (c: Country) => string }
> = {
  flag: {
    title: "Flag Quiz",
    blurb: "Which country does this flag belong to?",
    question: () => "Which country does this flag belong to?",
  },
  capital: {
    title: "Capital Quiz",
    blurb: "Do you know the world's capitals?",
    question: (c) => `What is the capital of ${c.name}?`,
  },
  outline: {
    title: "Outline Quiz",
    blurb: "Name the country from its shape alone.",
    question: () => "Which country has this outline?",
  },
  currency: {
    title: "Currency Quiz",
    blurb: "Dollars, dinars, dong and dram — what do they pay with?",
    question: (c) => `What currency is used in ${c.name}?`,
  },
  language: {
    title: "Language Quiz",
    blurb: "Which language is official where?",
    question: () => "Which is an official language of this country?",
  },
};

interface Question {
  target: Country;
  options: Country[];
}

function buildQuestions(mode: QuizMode): Question[] {
  const pool = mode === "outline" ? OUTLINE_COUNTRIES : COUNTRIES;
  return sampleCountries(QUESTIONS, pool).map((target) => {
    if (mode === "currency" || mode === "language") {
      // Options must have distinct labels, and no distractor may also be a
      // correct answer (shared currency, or sharing the target's language).
      const label = (c: Country) =>
        mode === "currency" ? c.currency : (c.languages[0] ?? "");
      const picked: Country[] = [];
      const seen = new Set([label(target)]);
      for (const c of shuffle(COUNTRIES)) {
        if (picked.length >= 3) break;
        if (c.code3 === target.code3 || seen.has(label(c))) continue;
        if (mode === "language" && target.languages.includes(label(c))) continue;
        seen.add(label(c));
        picked.push(c);
      }
      return { target, options: placeCorrectOption(target, picked) };
    }
    return {
      target,
      options: placeCorrectOption(target, distractors(target, 3, pool)),
    };
  });
}

function optionLabel(mode: QuizMode, c: Country): string {
  if (mode === "capital") return c.capital;
  if (mode === "currency")
    return c.currencySymbol ? `${c.currency} (${c.currencySymbol})` : c.currency;
  if (mode === "language") return c.languages[0] ?? c.name;
  return c.name;
}

function explanation(mode: QuizMode, c: Country): string {
  if (mode === "capital")
    return `${c.capital} is the capital of ${c.name} (${c.subregion}).`;
  if (mode === "currency")
    return `People in ${c.name} pay with the ${c.currency}${c.currencySymbol ? ` (${c.currencySymbol})` : ""}.`;
  if (mode === "language")
    return `${c.name}'s official language${c.languages.length > 1 ? "s are" : " is"} ${c.languages.join(", ")}.`;
  return `${c.name} — capital ${c.capital}, ${c.subregion}, population ${fmtPopulation(c.population)}.`;
}

export function Quiz({
  mode,
  visitorId,
  best,
  stamps,
  onExit,
}: {
  mode: QuizMode;
  visitorId: string;
  best: number | null;
  stamps: Set<string>;
  onExit: () => void;
}) {
  const meta = MODE_META[mode];
  const [round, setRound] = useState(0);
  const questions = useMemo(() => buildQuestions(mode), [mode, round]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [finished, setFinished] = useState(false);
  const [earned, setEarned] = useState<string[]>([]);
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();
  const timer = useCountdownTimer(TIME_LIMIT_MS[mode], !finished, `${mode}-${round}`, () => {
    if (!finished) {
      setFinished(true);
      if (!recordedRef.current && !record.isPending) {
        record.mutate({ score: correct, stampCodes: earned });
      }
    }
  });

  const record = useMutation({
    mutationFn: (args: { score: number; stampCodes: string[] }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode,
        dateKey: utcDateKey(),
        score: args.score,
        total: QUESTIONS,
        detail: `${args.score}/${QUESTIONS}`,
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

  const q = questions[index];

  function pick(c: Country) {
    if (picked || !q) return;
    setPicked(c.code3);
    if (c.code3 === q.target.code3) {
      setCorrect((v) => v + 1);
      setEarned((e) => [...e, q.target.code3]);
      setStreak((v) => {
        const next = v + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
  }

  function next() {
    if (index + 1 >= QUESTIONS) {
      setFinished(true);
      if (!recordedRef.current && !record.isPending) {
        record.mutate({ score: correct, stampCodes: earned });
      }
    } else {
      setIndex(index + 1);
      setPicked(null);
    }
  }

  function restart() {
    recordedRef.current = false;
    eventIdRef.current = newClientEventId();
    setSaveError("");
    ownedBeforeRef.current = stamps;
    setRound((r) => r + 1);
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setStreak(0);
    setBestStreak(0);
    setEarned([]);
    setFinished(false);
  }

  if (finished) {
    const rank = rankFor(correct, QUESTIONS);
    const isBest = best === null || correct > best;
    const earnedCountries = earned
      .map((code) => COUNTRY_BY_CODE3.get(code))
      .filter((c): c is Country => Boolean(c));
    const visualCountry =
      mode === "outline"
        ? earnedCountries.find((c) => questions.some((question) => question.target.code3 === c.code3))
        : earnedCountries[earnedCountries.length - 1];
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Trophy size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
            {meta.title}: {correct}/{QUESTIONS}
          </h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">
            Rank <span className="text-xl font-black text-[var(--accent)]">{rank}</span>
            {" · "}best streak {bestStreak}
            {isBest ? " · new personal best!" : best !== null ? ` · personal best ${best}/${QUESTIONS}` : ""}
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
            onRetry={() => record.mutate({ score: correct, stampCodes: earned })}
          />
          <div className="mt-6 flex justify-center">
            <ShareButtons
              text={`GeoQuest ${meta.title}: I scored ${correct}/${QUESTIONS} (rank ${rank}). Can you beat it?`}
              card={{
                title: meta.title,
                headline: `${correct}/${QUESTIONS}`,
                subheadline: `Rank ${rank} · ${meta.blurb}`,
                stats: [
                  { label: "Rank", value: rank },
                  { label: "Best streak", value: String(bestStreak) },
                  { label: "Accuracy", value: `${correct * 10}%` },
                ],
                visual: visualCountry
                  ? {
                      kind: mode === "outline" ? "outline" : "flag",
                      country: visualCountry,
                      label: visualCountry.name,
                    }
                  : { kind: "world" },
                cta: "Can you beat my score?",
              }}
            />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <RotateCcw size={18} aria-hidden /> Play again
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)] transition hover:brightness-105"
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

  if (!q) return null;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
            {meta.title}
          </h1>
          <p className="text-[var(--dim)]">
            {meta.blurb} {QUESTIONS} questions in {TIME_LIMIT_MS[mode] / 1000}s.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <GameTimer remainingMs={timer.remainingMs} />
          <span className="rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
            Score {correct}
          </span>
          {streak >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 font-bold text-[var(--on-accent)]">
              <Flame size={16} aria-hidden /> {streak}
            </span>
          )}
        </div>
      </div>

      <div
        className="mt-4 flex gap-1.5"
        aria-label={`Question ${index + 1} of ${QUESTIONS}`}
      >
        {questions.map((_, i) => (
          <span
            key={i}
            className={`h-2 flex-1 rounded-full ${
              i < index
                ? "bg-[var(--teal)]"
                : i === index
                  ? "bg-[var(--accent)]"
                  : "bg-[var(--border)]"
            }`}
          />
        ))}
      </div>
      <p className="mt-2 text-sm font-bold text-[var(--dim)]">
        Question {index + 1} of {QUESTIONS}
        {best !== null ? ` · personal best ${best}/${QUESTIONS}` : ""}
      </p>

      <div
        key={`${round}-${index}`}
        className="gq-rise mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-6 ring-1 ring-[var(--border)]"
      >
        {mode === "flag" && (
          <FlagImg
            country={q.target}
            decorative
            className="mx-auto h-40 w-60 shadow-lg sm:h-48 sm:w-72"
          />
        )}
        {(mode === "capital" || mode === "currency" || mode === "language") && (
          <FlagImg country={q.target} decorative className="mx-auto h-24 w-36 shadow" />
        )}
        {mode === "outline" && (
          <OutlineSvg country={q.target} decorative className="mx-auto h-52 w-52 max-w-full" />
        )}
        <h2 className="mt-5 text-center text-xl font-black text-[var(--text)] sm:text-2xl">
          {meta.question(q.target)}
        </h2>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {q.options.map((c) => {
            const isTarget = c.code3 === q.target.code3;
            const isPicked = picked === c.code3;
            let cls =
              "bg-[var(--surface-alt)] text-[var(--text)] ring-[var(--border)] hover:ring-[var(--accent)]";
            if (picked && isTarget)
              cls = "bg-[var(--green)]/15 text-[var(--text)] ring-[var(--green)]";
            else if (picked && isPicked)
              cls = "bg-[var(--red)]/10 text-[var(--text)] ring-[var(--red)]";
            else if (picked) cls = "bg-[var(--surface-alt)] text-[var(--dim)] ring-[var(--border)]";
            return (
              <button
                key={c.code3}
                type="button"
                disabled={picked !== null}
                onClick={() => pick(c)}
                className={`flex items-center gap-2.5 rounded-[var(--radius)] px-4 py-3.5 text-left text-base font-bold ring-2 transition ${cls}`}
              >
                {(mode === "flag" || mode === "outline") && picked && (
                  <FlagImg country={c} decorative className="h-6 w-9 shrink-0" />
                )}
                <span className="min-w-0 flex-1">{optionLabel(mode, c)}</span>
                {picked && isTarget && (
                  <Check size={20} className="shrink-0 text-[var(--green)]" aria-hidden />
                )}
                {picked && isPicked && !isTarget && (
                  <X size={20} className="shrink-0 text-[var(--red)]" aria-hidden />
                )}
              </button>
            );
          })}
        </div>

        {picked && (
          <div className="gq-rise mt-5">
            <p
              role="status"
              className={`font-bold ${
                picked === q.target.code3 ? "text-[var(--green)]" : "text-[var(--red)]"
              }`}
            >
              {picked === q.target.code3 ? "Correct! " : "Not quite. "}
              <span className="font-semibold text-[var(--text)]">
                {explanation(mode, q.target)}
              </span>
            </p>
            <button
              type="button"
              onClick={next}
              className="mt-4 w-full rounded-full bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              {index + 1 >= QUESTIONS ? "See my result" : "Next question"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
