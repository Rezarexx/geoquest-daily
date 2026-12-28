import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Flame, Play, RotateCcw, Timer, Trophy, Zap } from "lucide-react";
import { api } from "../api";
import { COUNTRY_BY_CODE3, type Country } from "../data/countries";
import {
  buildMixedQuestions,
  newClientEventId,
  rankFor,
  secureRandom,
  utcDateKey,
  type MixedQuestion,
  sessionToken,
} from "../lib/game";
import { AdSlot, SaveNotice, ShareButtons, StampNotice, fmtElapsed } from "./ui";
import { MixedQuestionView } from "./Mixed";

const DURATION_MS = 60000;
const BATCH = 40;

type Phase = "intro" | "playing" | "done";

export function TimeAttack({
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
  const [phase, setPhase] = useState<Phase>("intro");
  const [questions, setQuestions] = useState<MixedQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [earned, setEarned] = useState<string[]>([]);
  const [remainingMs, setRemainingMs] = useState(DURATION_MS);
  const deadlineRef = useRef(0);
  const stateRef = useRef({ score: 0, attempts: 0, earned: [] as string[] });
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();

  const record = useMutation({
    mutationFn: (args: { score: number; attempts: number; stampCodes: string[] }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode: "timeattack",
        dateKey: utcDateKey(),
        score: args.score,
        total: args.attempts,
        detail: `${args.score} correct in 60s`,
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

  function finish() {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    setRemainingMs(0);
    setPhase("done");
    if (!recordedRef.current && !record.isPending) {
      record.mutate({
        score: stateRef.current.score,
        attempts: stateRef.current.attempts,
        stampCodes: stateRef.current.earned,
      });
    }
  }

  // Countdown driven by a deadline timestamp so it stays accurate even if
  // the tab stutters; checked 10× per second for a smooth bar.
  useEffect(() => {
    if (phase !== "playing") return;
    const t = setInterval(() => {
      const left = deadlineRef.current - Date.now();
      if (left <= 0) {
        finish();
      } else {
        setRemainingMs(left);
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(
    () => () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    },
    [],
  );

  function start() {
    ownedBeforeRef.current = stamps;
    recordedRef.current = false;
    eventIdRef.current = newClientEventId();
    setSaveError("");
    stateRef.current = { score: 0, attempts: 0, earned: [] };
    setQuestions(
      buildMixedQuestions(Math.floor(secureRandom() * 2000000000) + 1, BATCH),
    );
    setIndex(0);
    setPicked(null);
    setScore(0);
    setAttempts(0);
    setStreak(0);
    setBestStreak(0);
    setEarned([]);
    setRemainingMs(DURATION_MS);
    deadlineRef.current = Date.now() + DURATION_MS;
    setPhase("playing");
  }

  const q = questions[index];

  function pick(country: Country) {
    if (picked || !q || phase !== "playing") return;
    if (Date.now() >= deadlineRef.current) {
      finish();
      return;
    }
    setPicked(country.code3);
    const correct = country.code3 === q.target.code3;
    stateRef.current.attempts += 1;
    setAttempts(stateRef.current.attempts);
    if (correct) {
      stateRef.current.score += 1;
      stateRef.current.earned = [...stateRef.current.earned, q.target.code3];
      setScore(stateRef.current.score);
      setEarned(stateRef.current.earned);
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
    } else {
      setStreak(0);
    }
    advanceTimerRef.current = setTimeout(
      () => {
        if (Date.now() >= deadlineRef.current) {
          finish();
          return;
        }
        setIndex((i) => {
          if (i + 1 >= questions.length) {
            setQuestions((prev) => [
              ...prev,
              ...buildMixedQuestions(Math.floor(secureRandom() * 2000000000) + 1, BATCH),
            ]);
          }
          return i + 1;
        });
        setPicked(null);
      },
      correct ? 450 : 900,
    );
  }

  if (phase === "intro") {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="overflow-hidden rounded-3xl bg-[#0b2a4a] px-6 py-8 text-center text-white">
          <Zap size={44} className="mx-auto text-[#ff8a3d]" aria-hidden />
          <h1 className="mt-3 text-4xl font-black tracking-tight">Time Attack</h1>
          <p className="mx-auto mt-2 max-w-md text-lg font-medium text-white/80">
            60 seconds. Flags, capitals, outlines and higher-or-lower, one after
            another. How many can you get right?
          </p>
          {best !== null && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold">
              <Trophy size={16} aria-hidden /> Personal best: {best} correct
            </p>
          )}
          <div>
            <button
              type="button"
              onClick={start}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-8 py-4 text-lg font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <Play size={21} aria-hidden /> Start — 60 seconds
            </button>
          </div>
          <p className="mt-4 text-sm font-semibold text-white/65">
            Correct answers also collect passport stamps. Answer 12 to earn the
            Speedster badge.
          </p>
        </div>
        <div className="mt-6">
          <AdSlot />
        </div>
      </div>
    );
  }

  if (phase === "done") {
    const visualCountry = earned
      .map((code) => COUNTRY_BY_CODE3.get(code))
      .filter((c): c is Country => Boolean(c))
      .at(-1);
    const accuracy = attempts ? Math.round((score / attempts) * 100) : 0;
    const isBest = best === null || score > best;
    const rank = rankFor(score, 20);
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Timer size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-4xl font-black text-[var(--text)]">
            {score} correct in 60s
          </h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">
            {attempts} answered · {accuracy}% accuracy · best streak {bestStreak} ·
            rank <span className="text-lg font-black text-[var(--accent)]">{rank}</span>
            {isBest ? " · new personal best!" : best !== null ? ` · personal best ${best}` : ""}
          </p>
          <div className="mx-auto mt-5 max-w-md text-left">
            <StampNotice earnedCodes={earned} ownedBefore={ownedBeforeRef.current} />
          </div>
          <SaveNotice
            error={saveError}
            saving={record.isPending}
            onRetry={() =>
              record.mutate({
                score: stateRef.current.score,
                attempts: stateRef.current.attempts,
                stampCodes: stateRef.current.earned,
              })
            }
          />
          <div className="mt-6 flex justify-center">
            <ShareButtons
              text={`GeoQuest Time Attack: ${score} correct answers in 60 seconds (${accuracy}% accuracy). Can you beat it?`}
              card={{
                title: "Time Attack · 60 seconds",
                headline: `${score} correct`,
                subheadline: "Flags, capitals, outlines and higher-or-lower — against the clock.",
                stats: [
                  { label: "Accuracy", value: `${accuracy}%` },
                  { label: "Best streak", value: String(bestStreak) },
                  { label: "Rank", value: rank },
                ],
                visual: visualCountry
                  ? { kind: "flag", country: visualCountry, label: visualCountry.name }
                  : { kind: "world" },
                cta: "Beat my 60 seconds",
              }}
            />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={start}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <RotateCcw size={18} aria-hidden /> Go again
            </button>
            <button
              type="button"
              onClick={onExit}
              className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)]"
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

  const seconds = Math.ceil(remainingMs / 1000);
  const pct = Math.max(0, Math.min(100, (remainingMs / DURATION_MS) * 100));
  const urgent = remainingMs <= 10000;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className="inline-flex items-center gap-2 text-2xl font-black tracking-tight text-[var(--text)]">
          <Zap size={24} className="text-[var(--accent)]" aria-hidden /> Time Attack
        </h1>
        <div className="flex gap-2">
          {streak >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 font-bold text-[var(--on-accent)]">
              <Flame size={16} aria-hidden /> {streak}
            </span>
          )}
          <span className="rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold text-[var(--text)] ring-1 ring-[var(--border)]">
            Score {score}
          </span>
        </div>
      </div>

      <div
        className="mt-4 h-3 overflow-hidden rounded-full bg-[var(--border)]"
        role="timer"
        aria-label={`Time left: ${seconds} seconds`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            urgent ? "bg-[var(--red)]" : "bg-[var(--teal)]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <p
        className={`mt-1.5 text-right text-lg font-black tabular-nums ${
          urgent ? "text-[var(--red)]" : "text-[var(--dim)]"
        }`}
        aria-hidden
      >
        Time left {fmtElapsed(seconds * 1000)}
      </p>

      {q && (
        <div
          key={index}
          className="gq-rise mt-2 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-5 ring-1 ring-[var(--border)]"
        >
          <MixedQuestionView question={q} picked={picked} onPick={pick} compact />
        </div>
      )}
    </div>
  );
}
