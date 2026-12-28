import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Clock,
  Copy,
  Crown,
  KeyRound,
  Play,
  RotateCcw,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { actionFields } from "../lib/fields";
import { api, type ApiResponse } from "../api";

const FIELDS = actionFields();
import { COUNTRY_BY_CODE3, type Country } from "../data/countries";
import { buildMixedQuestions, newClientEventId, safeStorageGet, safeStorageSet, secureRandom, shareText, type MixedQuestion,
  sessionToken,
} from "../lib/game";
import {
  AdSlot,
  GameTimer,
  SectionTitle,
  ShareButtons,
  StampNotice,
  useCountdownTimer,
} from "./ui";
import { MixedQuestionView } from "./Mixed";

type DuelInfo = ApiResponse<typeof api, "getChallenge">;
type MyChallenge = ApiResponse<typeof api, "getState">["myChallenges"][number];
type Phase = "home" | "playing" | "finishing" | "done" | "view";

const QUESTIONS = 5;

export function Challenge({
  visitorId,
  stamps,
  myChallenges,
  onExit,
}: {
  visitorId: string;
  stamps: Set<string>;
  myChallenges: MyChallenge[];
  onExit: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("home");
  const [name, setName] = useState(() => safeStorageGet("gq-player-name") ?? "");
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [role, setRole] = useState<"creator" | "opponent">("creator");
  const [seed, setSeed] = useState(0);
  const [questions, setQuestions] = useState<MixedQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [earned, setEarned] = useState<string[]>([]);
  const [duel, setDuel] = useState<DuelInfo | null>(null);
  const [createdCode, setCreatedCode] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const eventIdRef = useRef(newClientEventId());
  const queryClient = useQueryClient();
  const [session, setSession] = useState(0);
  // 2:00 for 5 mixed questions — same limit for creator and opponent.
  const timer = useCountdownTimer(120 * 1000, phase === "playing", session, () => {
    if (phase === "playing") finish(score, earned);
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const createMutation = useMutation({
    mutationFn: (args: { seed: number; score: number; stampCodes: string[] }) =>
      api.createChallenge({
        token: sessionToken(),
        visitorId,
        creatorName: name.trim(),
        seed: args.seed,
        score: args.score,
        stampCodes: args.stampCodes,
        clientEventId: eventIdRef.current,
      }),
    onSuccess: (res) => {
      setCreatedCode(res.code);
      setPhase("done");
      invalidate();
    },
    onError: () => {
      setError("Your duel could not be saved — check your connection and tap retry.");
      setPhase("done");
    },
  });

  const submitMutation = useMutation({
    mutationFn: (args: { code: string; score: number; stampCodes: string[] }) =>
      api.submitChallenge({
        token: sessionToken(),
        visitorId,
        code: args.code,
        opponentName: name.trim(),
        score: args.score,
        stampCodes: args.stampCodes,
        clientEventId: eventIdRef.current,
      }),
    onSuccess: (res) => {
      setDuel(res);
      if (res.message) setError(res.message);
      setPhase("done");
      invalidate();
    },
    onError: () => {
      setError("Your score could not be saved — check your connection and tap retry.");
      setPhase("done");
    },
  });

  const lookupMutation = useMutation({
    mutationFn: (code: string) => api.getChallenge({ visitorId, code }),
    onError: () => setError("Could not look up that code — check your connection."),
  });

  const q = questions[index];
  const myName = name.trim();

  function saveName(): boolean {
    if (!myName) {
      setError("Enter your name first — your friend will see it next to your score.");
      return false;
    }
    safeStorageSet("gq-player-name", myName);
    setError("");
    return true;
  }

  function startRun(runRole: "creator" | "opponent", runSeed: number) {
    ownedBeforeRef.current = stamps;
    eventIdRef.current = newClientEventId();
    setRole(runRole);
    setSeed(runSeed);
    setQuestions(buildMixedQuestions(runSeed, QUESTIONS));
    setIndex(0);
    setPicked(null);
    setScore(0);
    setEarned([]);
    setError("");
    setNotice("");
    setSession((s) => s + 1);
    setPhase("playing");
  }

  function startCreate() {
    if (!saveName()) return;
    setDuel(null);
    setCreatedCode("");
    startRun("creator", Math.floor(secureRandom() * 2000000000) + 1);
  }

  async function startJoin() {
    if (!saveName()) return;
    const code = joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setError("Enter the 6-character challenge code your friend sent you.");
      return;
    }
    const info = await lookupMutation.mutateAsync(code).catch(() => null);
    if (!info) return;
    if (!info.found) {
      setError(info.message);
      return;
    }
    setDuel(info);
    if (info.role === "creator" || info.status === "completed") {
      setPhase("view");
      return;
    }
    startRun("opponent", info.seed);
  }

  async function viewDuel(code: string) {
    setError("");
    const info = await lookupMutation.mutateAsync(code).catch(() => null);
    if (!info) return;
    if (!info.found) {
      setError(info.message);
      return;
    }
    setDuel(info);
    setPhase("view");
  }

  function pick(country: Country) {
    if (picked || !q) return;
    setPicked(country.code3);
    if (country.code3 === q.target.code3) {
      setScore((s) => s + 1);
      setEarned((e) => [...e, q.target.code3]);
    }
  }

  function finish(finalScore: number, finalEarned: string[]) {
    setPhase("finishing");
    if (role === "creator") {
      createMutation.mutate({ seed, score: finalScore, stampCodes: finalEarned });
    } else if (duel) {
      submitMutation.mutate({
        code: duel.code,
        score: finalScore,
        stampCodes: finalEarned,
      });
    }
  }

  function next() {
    if (index + 1 >= QUESTIONS) {
      finish(score, earned);
    } else {
      setIndex(index + 1);
      setPicked(null);
    }
  }

  function retryFinish() {
    setError("");
    finish(score, earned);
  }

  const shareCreated = useMemo(
    () =>
      `GeoQuest Duel: I scored ${score}/${QUESTIONS}. Think you can beat me? Open GeoQuest Daily, tap Challenge a Friend, and enter code ${createdCode} to play the exact same 5 questions.`,
    [score, createdCode],
  );

  /* ------------------------------ playing ------------------------------ */
  if (phase === "playing" && q) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-sm font-bold tracking-wide text-[var(--accent)] uppercase">
              <Swords size={16} aria-hidden /> Challenge a Friend
            </p>
            <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
              {role === "creator"
                ? "Set the score to beat"
                : `Beat ${duel?.creatorName ?? "your friend"}'s ${duel?.creatorScore ?? 0}/${QUESTIONS}`}
            </h1>
          </div>
          <span className="flex shrink-0 flex-wrap justify-end gap-2">
            <GameTimer remainingMs={timer.remainingMs} />
            <span className="rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
              Score {score}
            </span>
          </span>
        </div>

        <div className="mt-4 flex gap-1.5" aria-label={`Question ${index + 1} of ${QUESTIONS}`}>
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
          Question {index + 1} of {QUESTIONS} · same 5 questions and 2:00 limit for both players
        </p>

        <div
          key={`${seed}-${index}`}
          className="gq-rise mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-6 ring-1 ring-[var(--border)]"
        >
          <MixedQuestionView question={q} picked={picked} onPick={pick} />
          {picked && (
            <button
              type="button"
              onClick={next}
              className="mt-5 w-full rounded-full bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              {index + 1 >= QUESTIONS ? "Finish the duel" : "Next question"}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (phase === "finishing") {
    return (
      <p className="py-16 text-center font-bold text-[var(--dim)]" role="status">
        Saving your duel…
      </p>
    );
  }

  /* ------------------------------- done -------------------------------- */
  if (phase === "done") {
    const failed = role === "creator" ? !createdCode : !duel?.opponentScore && duel?.opponentScore !== 0;
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Swords size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          {timer.started && (
            <p className="mt-3 flex justify-center">
              <GameTimer remainingMs={timer.remainingMs} label={timer.expired ? "Time's up" : "Time left"} />
            </p>
          )}
          {role === "creator" && createdCode ? (
            <>
              <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
                You scored {score}/{QUESTIONS}
              </h1>
              <p className="mx-auto mt-2 max-w-md font-semibold text-[var(--dim)]">
                Send this code to a friend. They enter it in Challenge a Friend and
                play the exact same 5 questions.
              </p>
              <p
                className="mx-auto mt-5 w-fit rounded-2xl bg-[var(--navy)] px-8 py-4 text-4xl font-black tracking-[0.3em] text-white dark:text-[#0b2a4a]"
                aria-label={`Challenge code ${createdCode.split("").join(" ")}`}
              >
                {createdCode}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
                  onClick={async () => {
                    const r = await shareText(shareCreated);
                    setNotice(
                      r === "shared"
                        ? "Challenge shared!"
                        : r === "copied"
                          ? "Challenge copied — paste it to your friend."
                          : r === "cancelled"
                            ? "Sharing cancelled."
                            : "Copy failed on this device.",
                    );
                  }}
                >
                  <Users size={18} aria-hidden /> Challenge a friend
                </button>
                <button
                  type="button"
                  aria-label="Copy challenge code"
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-alt)] px-5 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)]"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(createdCode);
                      setNotice("Code copied.");
                    } catch {
                      setNotice("Copy failed on this device.");
                    }
                  }}
                >
                  <Copy size={18} aria-hidden /> Copy code
                </button>
              </div>
              {notice && (
                <p role="status" className="mt-3 font-semibold text-[var(--teal)]">
                  {notice}
                </p>
              )}
              <div className="mt-5 flex justify-center">
                <ShareButtons
                  shareLabel="Share duel card"
                  text={shareCreated}
                  card={{
                    title: "Challenge a Friend",
                    headline: `Beat my ${score}/5`,
                    subheadline: `Duel code ${createdCode} · Same 5 questions for both players`,
                    stats: [
                      { label: "My score", value: `${score}/5` },
                      { label: "Duel code", value: createdCode },
                      { label: "Questions", value: "5" },
                    ],
                    visual: (() => {
                      const visualCountry = earned
                        .map((code) => COUNTRY_BY_CODE3.get(code))
                        .filter((c): c is Country => Boolean(c))
                        .at(-1);
                      return visualCountry
                        ? { kind: "flag" as const, country: visualCountry, label: visualCountry.name }
                        : { kind: "world" as const };
                    })(),
                    cta: `Enter code ${createdCode}`,
                  }}
                />
              </div>
            </>
          ) : role === "opponent" && duel && duel.opponentScore !== null ? (
            <>
              <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
                {score > duel.creatorScore
                  ? "You win the duel!"
                  : score === duel.creatorScore
                    ? "It's a draw!"
                    : `${duel.creatorName} wins this time`}
              </h1>
              <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-3">
                <ScoreBox
                  name={duel.creatorName}
                  score={duel.creatorScore}
                  total={duel.total}
                  winner={duel.creatorScore > score}
                />
                <ScoreBox
                  name={myName || "You"}
                  score={score}
                  total={duel.total}
                  winner={score > duel.creatorScore}
                />
              </div>
              <div className="mt-6 flex justify-center">
                <ShareButtons
                  text={`GeoQuest Duel: ${myName} ${score}/${duel.total} vs ${duel.creatorName} ${duel.creatorScore}/${duel.total}. ${
                    score > duel.creatorScore
                      ? "I win!"
                      : score === duel.creatorScore
                        ? "A draw!"
                        : "Rematch?"
                  }`}
                  card={{
                    title: "Challenge a Friend",
                    headline: `${score}/${duel.total} vs ${duel.creatorScore}/${duel.total}`,
                    subheadline: `${myName} vs ${duel.creatorName}`,
                    stats: [
                      { label: myName || "You", value: `${score}/${duel.total}` },
                      { label: duel.creatorName, value: `${duel.creatorScore}/${duel.total}` },
                      {
                        label: "Result",
                        value:
                          score > duel.creatorScore
                            ? "Won"
                            : score === duel.creatorScore
                              ? "Draw"
                              : "Lost",
                      },
                    ],
                    visual: (() => {
                      const visualCountry = earned
                        .map((code) => COUNTRY_BY_CODE3.get(code))
                        .filter((c): c is Country => Boolean(c))
                        .at(-1);
                      return visualCountry
                        ? { kind: "flag" as const, country: visualCountry, label: visualCountry.name }
                        : { kind: "world" as const };
                    })(),
                    cta: "Rematch?",
                  }}
                />
              </div>
            </>
          ) : (
            <>
              <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
                You scored {score}/{QUESTIONS}
              </h1>
              {error && (
                <p role="alert" className="mt-2 font-semibold text-[var(--red)]">
                  {error}
                </p>
              )}
              {failed && (
                <button
                  type="button"
                  onClick={retryFinish}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
                >
                  <RotateCcw size={18} aria-hidden /> Retry saving
                </button>
              )}
            </>
          )}

          <div className="mx-auto mt-6 max-w-md text-left">
            <StampNotice earnedCodes={earned} ownedBefore={ownedBeforeRef.current} />
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPhase("home");
                setError("");
                setNotice("");
              }}
              className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)]"
            >
              All duels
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

  /* ------------------------------- view -------------------------------- */
  if (phase === "view" && duel) {
    const completed = duel.status === "completed" && duel.opponentScore !== null;
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Swords size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
            Duel {duel.code}
          </h1>
          {completed ? (
            <>
              <div className="mx-auto mt-5 grid max-w-md grid-cols-2 gap-3">
                <ScoreBox
                  name={duel.creatorName}
                  score={duel.creatorScore}
                  total={duel.total}
                  winner={duel.creatorScore > (duel.opponentScore ?? 0)}
                />
                <ScoreBox
                  name={duel.opponentName ?? "Challenger"}
                  score={duel.opponentScore ?? 0}
                  total={duel.total}
                  winner={(duel.opponentScore ?? 0) > duel.creatorScore}
                />
              </div>
              <p className="mt-4 font-bold text-[var(--dim)]">
                {duel.creatorScore === duel.opponentScore
                  ? "It ended in a draw."
                  : `${duel.creatorScore > (duel.opponentScore ?? 0) ? duel.creatorName : duel.opponentName} won this duel.`}
              </p>
            </>
          ) : (
            <>
              <p className="mx-auto mt-2 max-w-md font-semibold text-[var(--dim)]">
                {duel.creatorName} scored {duel.creatorScore}/{duel.total} and is
                waiting for a challenger. Send them the code:
              </p>
              <p
                className="mx-auto mt-4 w-fit rounded-2xl bg-[var(--navy)] px-8 py-4 text-4xl font-black tracking-[0.3em] text-white dark:text-[#0b2a4a]"
                aria-label={`Challenge code ${duel.code.split("").join(" ")}`}
              >
                {duel.code}
              </p>
              <button
                type="button"
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
                onClick={async () => {
                  const r = await shareText(
                    `GeoQuest Duel: I scored ${duel.creatorScore}/${duel.total}. Think you can beat me? Open GeoQuest Daily, tap Challenge a Friend, and enter code ${duel.code} to play the exact same 5 questions.`,
                  );
                  setNotice(
                    r === "shared"
                      ? "Challenge shared!"
                      : r === "copied"
                        ? "Challenge copied — paste it to your friend."
                        : r === "cancelled"
                          ? "Sharing cancelled."
                          : "Copy failed on this device.",
                  );
                }}
              >
                <Users size={18} aria-hidden /> Send the challenge
              </button>
              {notice && (
                <p role="status" className="mt-3 font-semibold text-[var(--teal)]">
                  {notice}
                </p>
              )}
            </>
          )}
          <div className="mt-6">
            <button
              type="button"
              onClick={() => {
                setPhase("home");
                setNotice("");
              }}
              className="rounded-full bg-[var(--surface-alt)] px-6 py-3 font-black text-[var(--text)] ring-1 ring-[var(--border)]"
            >
              All duels
            </button>
          </div>
        </div>
        <div className="mt-6">
          <AdSlot />
        </div>
      </div>
    );
  }

  /* ------------------------------- home -------------------------------- */
  return (
    <div className="mx-auto w-full max-w-2xl">
      <h1 className="inline-flex items-center gap-2.5 text-3xl font-black tracking-tight text-[var(--text)]">
        <Swords size={30} className="text-[var(--accent)]" aria-hidden />
        Challenge a Friend
      </h1>
      <p className="mt-1 text-[var(--dim)]">
        Play 5 mixed questions, send the code to a friend, and see who knows the
        world better. Both of you get the exact same questions.
      </p>

      <div className="mt-5 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 ring-1 ring-[var(--border)]">
        <label htmlFor="duel-name" className="font-black text-[var(--text)]">
          Your name
        </label>
        <input
          id="duel-name"
          {...FIELDS.createChallenge.creatorName}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError("");
          }}
          placeholder="e.g. Alex"
          autoComplete="nickname"
          className="mt-2 w-full rounded-full bg-[var(--surface-alt)] px-4 py-3 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
        />
        <p className="mt-1.5 text-sm font-medium text-[var(--dim)]">
          Shown to your friend next to your score.
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-3 font-semibold text-[var(--red)]">
          {error}
        </p>
      )}

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[var(--radius)] bg-[var(--navy)] px-5 py-5">
          <Play size={28} className="text-[#ff8a3d]" aria-hidden />
          <h2 className="mt-2 text-xl font-black text-white dark:text-[#0b2a4a]">
            Create a duel
          </h2>
          <p className="mt-1 font-medium text-white/75 dark:text-[#0b2a4a]/75">
            Answer 5 questions and get a code to send your friend.
          </p>
          <button
            type="button"
            onClick={startCreate}
            className="mt-4 w-full rounded-full bg-[var(--accent)] py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            Play &amp; create code
          </button>
        </div>

        <div className="rounded-[var(--radius)] bg-[var(--surface)] px-5 py-5 ring-1 ring-[var(--border)]">
          <KeyRound size={28} className="text-[var(--teal)]" aria-hidden />
          <h2 className="mt-2 text-xl font-black text-[var(--text)]">Join a duel</h2>
          <label htmlFor="duel-code" className="sr-only">
            Challenge code
          </label>
          <input
            id="duel-code"
            {...FIELDS.getChallenge.code}
            value={joinCode}
            onChange={(e) => {
              setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
              setError("");
            }}
            placeholder="ABC123"
            autoComplete="off"
            autoCapitalize="characters"
            className="mt-2 w-full rounded-full bg-[var(--surface-alt)] px-4 py-3 text-center text-lg font-black tracking-[0.3em] text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
          />
          <button
            type="button"
            onClick={startJoin}
            disabled={lookupMutation.isPending}
            className="mt-3 w-full rounded-full bg-[var(--teal)] py-3 font-black text-[#042f2f] transition hover:brightness-110 disabled:opacity-60"
          >
            {lookupMutation.isPending ? "Checking code…" : "Join & play"}
          </button>
        </div>
      </div>

      {myChallenges.length > 0 && (
        <div className="mt-7">
          <SectionTitle>Your duels</SectionTitle>
          <ul className="mt-3 space-y-2">
            {myChallenges.map((d) => {
              const waiting = d.opponentScore === null;
              const mine = d.role === "creator" ? d.creatorScore : d.opponentScore;
              const theirs = d.role === "creator" ? d.opponentScore : d.creatorScore;
              const otherName =
                d.role === "creator" ? d.opponentName : d.creatorName;
              return (
                <li key={d.code}>
                  <button
                    type="button"
                    onClick={() => viewDuel(d.code)}
                    className="flex w-full items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
                  >
                    <span className="rounded-lg bg-[var(--surface-alt)] px-2.5 py-1 font-black tracking-widest text-[var(--text)] ring-1 ring-[var(--border)]">
                      {d.code}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold text-[var(--text)]">
                        {waiting
                          ? `You scored ${d.creatorScore}/${d.total} — waiting for a challenger`
                          : `You ${mine}/${d.total} vs ${otherName ?? "friend"} ${theirs}/${d.total}`}
                      </span>
                      <span className="block text-sm font-semibold text-[var(--dim)]">
                        {waiting
                          ? "Tap to resend the code"
                          : mine !== null && theirs !== null && mine > theirs
                            ? "You won"
                            : mine === theirs
                              ? "Draw"
                              : "You lost"}
                      </span>
                    </span>
                    {waiting ? (
                      <Clock size={20} className="shrink-0 text-[var(--accent)]" aria-hidden />
                    ) : mine !== null && theirs !== null && mine > theirs ? (
                      <Crown size={20} className="shrink-0 text-[var(--accent)]" aria-hidden />
                    ) : (
                      <Check size={20} className="shrink-0 text-[var(--teal)]" aria-hidden />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="mt-7">
        <SectionTitle>How duels work</SectionTitle>
        <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            ["1 · Play 5", "Flags, capitals, outlines and higher-or-lower in one quick run."],
            ["2 · Send the code", "Share your 6-character code however you like — chat, text, in person."],
            ["3 · Compare", "Your friend plays the identical questions. Highest score wins."],
          ].map(([title, text]) => (
            <li
              key={title}
              className="rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3.5 ring-1 ring-[var(--border)]"
            >
              <p className="font-black text-[var(--teal)]">{title}</p>
              <p className="mt-1 font-medium text-[var(--dim)]">{text}</p>
            </li>
          ))}
        </ol>
      </div>

      <div className="mt-6 flex items-center gap-2 text-sm font-semibold text-[var(--dim)]">
        <Trophy size={16} className="text-[var(--accent)]" aria-hidden />
        Win a duel to earn the Duelist badge in your Passport.
      </div>

      <div className="mt-6">
        <AdSlot />
      </div>
    </div>
  );
}

function ScoreBox({
  name,
  score,
  total,
  winner,
}: {
  name: string;
  score: number;
  total: number;
  winner: boolean;
}) {
  return (
    <div
      className={`rounded-[var(--radius)] px-4 py-4 ring-2 ${
        winner
          ? "bg-[var(--green)]/12 ring-[var(--green)]"
          : "bg-[var(--surface-alt)] ring-[var(--border)]"
      }`}
    >
      {winner && <Crown size={22} className="mx-auto text-[var(--accent)]" aria-hidden />}
      <p className="mt-1 truncate font-black text-[var(--text)]">{name}</p>
      <p className="text-3xl font-black text-[var(--text)]">
        {score}
        <span className="text-lg text-[var(--dim)]">/{total}</span>
      </p>
    </div>
  );
}
