import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check, Sunrise, Trophy } from "lucide-react";
import { api } from "../api";
import {
  buildDailyTrio,
  countryOfDay,
  dailyNumber,
  fmtNumber,
  fmtPopulation,
  newClientEventId,
  safeStorageGet,
  safeStorageSet,
  sessionToken,
} from "../lib/game";
import { MixedQuestionView } from "./Mixed";
import {
  AdSlot,
  FlagImg,
  GameTimer,
  SaveNotice,
  ShareButtons,
  StampNotice,
  useCountdownTimer,
} from "./ui";

/** Shareable Country of the Day card for the home page. */
export function CountryOfDayCard({ dateKey }: { dateKey: string }) {
  const country = countryOfDay(dateKey);
  const facts: Array<[string, string]> = [
    ["Capital", country.capital],
    ["Region", `${country.subregion} · ${country.region}`],
    ["Population", `${fmtPopulation(country.population)} (${country.popYear})`],
    ["Land area", `${fmtNumber(country.area)} km²`],
    ["Language", country.languages.join(", ")],
    [
      "Currency",
      country.currencySymbol
        ? `${country.currency} (${country.currencySymbol})`
        : country.currency,
    ],
  ];
  return (
    <section
      aria-label="Country of the Day"
      className="flex flex-col rounded-[var(--radius)] bg-[var(--surface)] px-5 py-5 ring-1 ring-[var(--border)]"
    >
      <p className="inline-flex items-center gap-1.5 text-sm font-black tracking-wide text-[var(--teal)] uppercase">
        <Sunrise size={17} aria-hidden /> Country of the Day
      </p>
      <div className="mt-3 flex items-center gap-3.5">
        <FlagImg country={country} decorative className="h-14 w-[84px] shrink-0 shadow" />
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-black text-[var(--text)]">{country.name}</h2>
          <p className="truncate text-sm font-semibold text-[var(--dim)]">
            {country.official}
          </p>
        </div>
      </div>
      <dl className="mt-4 grid flex-1 grid-cols-2 gap-x-4 gap-y-2.5">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[11px] font-bold tracking-wide text-[var(--dim)] uppercase">
              {k}
            </dt>
            <dd className="text-sm font-semibold text-[var(--text)]">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
        {country.neighbors.length === 0
          ? "It shares no land border with any other country."
          : `It borders ${country.neighbors.join(", ")}.`}
      </p>
      <div className="mt-4">
        <ShareButtons
          shareLabel="Share country"
          text={`Country of the Day on GeoQuest Daily: ${country.name} — capital ${country.capital}, population ${fmtPopulation(country.population)}, currency ${country.currency}. A new country every day!`}
          card={{
            title: "Country of the Day",
            headline: country.name,
            subheadline: country.official,
            stats: [
              { label: "Capital", value: country.capital },
              { label: "Population", value: fmtPopulation(country.population) },
              { label: "Currency", value: country.currency },
            ],
            lines: [`${country.subregion} · ${country.region}`],
            visual: { kind: "flag", country, label: country.name },
            cta: "Discover a new country daily",
          }}
        />
      </div>
    </section>
  );
}

interface TrioSave {
  picks: string[];
  done: boolean;
  score: number;
}

function loadSave(
  vid: string,
  dateKey: string,
  questions: ReturnType<typeof buildDailyTrio>,
): TrioSave {
  try {
    const raw =
      safeStorageGet(`gq-trio-${vid}-${dateKey}`) ??
      safeStorageGet(`gq-trio-${dateKey}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TrioSave>;
      const rawPicks = Array.isArray(parsed.picks) ? parsed.picks : [];
      const picks = rawPicks
        .slice(0, questions.length)
        .filter(
          (code, i) =>
            typeof code === "string" &&
            questions[i]?.options.some((option) => option.code3 === code),
        );
      const done = Boolean(parsed.done) && picks.length === questions.length;
      const score = questions.filter(
        (question, i) => picks[i] === question.target.code3,
      ).length;
      return { picks, done, score };
    }
  } catch {
    // corrupted save — start fresh
  }
  return { picks: [], done: false, score: 0 };
}

export function DailyTrio({
  dateKey,
  visitorId,
  stamps,
  trioToday,
  onExit,
}: {
  dateKey: string;
  visitorId: string;
  stamps: Set<string>;
  /** Server record for today, if this visitor already finished the trio. */
  trioToday: { dateKey: string; score: number; total: number } | null;
  onExit: () => void;
}) {
  const todayKey = dateKey;
  const questions = useMemo(() => buildDailyTrio(todayKey), [todayKey]);
  const [save, setSave] = useState<TrioSave>(() => loadSave(visitorId, todayKey, questions));
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(loadSave(visitorId, todayKey, questions).picks.length - 1, 0), 2),
  );
  const [picked, setPicked] = useState<string | null>(() => {
    const initial = loadSave(visitorId, todayKey, questions);
    return initial.picks[Math.min(Math.max(initial.picks.length - 1, 0), 2)] ?? null;
  });
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();

  const record = useMutation({
    mutationFn: (args: { score: number; stampCodes: string[] }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode: "trio",
        dateKey: todayKey,
        score: args.score,
        total: 3,
        detail: `Daily Trio ${args.score}/3`,
        stampCodes: args.stampCodes,
        clientEventId: eventIdRef.current,
      }),
    onSuccess: () => {
      recordedRef.current = true;
      setSaveError("");
      queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: () =>
      setSaveError("Your trio result could not be saved — check your connection and retry."),
  });

  const done = save.done || trioToday !== null;
  // 1:30 for 3 quick challenges. A trio restored already-done never starts
  // the timer. On expiry unanswered challenges count as wrong.
  const timer = useCountdownTimer(
    90 * 1000,
    !done,
    `${visitorId}-${todayKey}`,
    () => {
      if (!done) {
        const picks = questions.map(
          (question, i) =>
            save.picks[i] ??
            question.options.find((o) => o.code3 !== question.target.code3)?.code3 ??
            question.target.code3,
        );
        const score = questions.filter(
          (question, i) => picks[i] === question.target.code3,
        ).length;
        persist({ picks, done: true, score });
        if (!recordedRef.current && !record.isPending) {
          record.mutate({
            score,
            stampCodes: questions
              .filter((question, i) => picks[i] === question.target.code3)
              .map((question) => question.target.code3),
          });
        }
      }
    },
  );
  const finalScore = save.done ? save.score : (trioToday?.score ?? 0);
  const q = questions[index];

  function persist(next: TrioSave) {
    setSave(next);
    safeStorageSet(`gq-trio-${visitorId}-${todayKey}`, JSON.stringify(next));
  }

  useEffect(() => {
    if (save.done && !trioToday && !recordedRef.current && !record.isPending) {
      record.mutate({
        score: save.score,
        stampCodes: questions
          .filter((question, i) => save.picks[i] === question.target.code3)
          .map((question) => question.target.code3),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [save.done, trioToday]);

  function pick(code3: string) {
    if (picked || done || save.picks.length > index) return;
    setPicked(code3);
    persist({ ...save, picks: [...save.picks, code3] });
  }

  function next() {
    if (index + 1 >= questions.length) {
      const score = questions.filter(
        (question, i) => save.picks[i] === question.target.code3,
      ).length;
      persist({ picks: save.picks, done: true, score });
      if (!recordedRef.current && !record.isPending) {
        record.mutate({
          score,
          stampCodes: questions
            .filter((question, i) => save.picks[i] === question.target.code3)
            .map((question) => question.target.code3),
        });
      }
    } else {
      setIndex(index + 1);
      setPicked(null);
    }
  }

  if (done) {
    const hasLocalPicks = save.picks.length === questions.length;
    const squares = hasLocalPicks
      ? questions
          .map((question, i) =>
            save.picks[i] === question.target.code3 ? "🟩" : "🟥",
          )
          .join("")
      : "🌍✨🌍";
    const visualQuestion = questions.find(
      (question, i) => save.picks[i] === question.target.code3,
    );
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Trophy size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
            Daily Trio #{dailyNumber(todayKey)}: {finalScore}/3
          </h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">
            {finalScore === 3
              ? "Perfect trio! Come back tomorrow for three fresh challenges."
              : "Three new challenges arrive tomorrow at 00:00 UTC."}
          </p>
          {timer.started && (
            <p className="mt-3 flex justify-center">
              <GameTimer
                remainingMs={timer.remainingMs}
                label={timer.expired ? "Time's up" : "Time left"}
              />
            </p>
          )}
          <p className="mt-4 text-3xl" aria-hidden>
            {squares}
          </p>
          <ul className="mx-auto mt-5 max-w-md space-y-1.5 text-left">
            {questions.map((question, i) => {
              const correct = save.picks[i] === question.target.code3;
              return (
                <li
                  key={i}
                  className="flex items-center gap-2.5 rounded-[var(--radius)] bg-[var(--surface-alt)] px-3.5 py-2 font-semibold text-[var(--text)] ring-1 ring-[var(--border)]"
                >
                  <FlagImg country={question.target} decorative className="h-5 w-8 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">
                    {question.kind === "flag"
                      ? `Flag: ${question.target.name}`
                      : question.kind === "capital"
                        ? `Capital of ${question.target.name}: ${question.target.capital}`
                        : `${question.target.name} wins the comparison`}
                  </span>
                  {save.picks[i] ? (
                    correct ? (
                      <Check size={19} className="shrink-0 text-[var(--green)]" aria-hidden />
                    ) : (
                      <span className="shrink-0 font-black text-[var(--red)]" aria-hidden>
                        ✕
                      </span>
                    )
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="mx-auto mt-5 max-w-md text-left">
            <StampNotice
              earnedCodes={questions
                .filter((question, i) => save.picks[i] === question.target.code3)
                .map((question) => question.target.code3)}
              ownedBefore={ownedBeforeRef.current}
            />
          </div>
          <SaveNotice
            error={saveError}
            saving={record.isPending}
            onRetry={() =>
              record.mutate({
                score: save.score,
                stampCodes: questions
                  .filter((question, i) => save.picks[i] === question.target.code3)
                  .map((question) => question.target.code3),
              })
            }
          />
          <div className="mt-6 flex justify-center">
            <ShareButtons
              text={`GeoQuest Daily Trio #${dailyNumber(todayKey)}: ${finalScore}/3 ${squares} — three quick geography challenges, same for everyone today.`}
              card={{
                title: `Daily Trio #${dailyNumber(todayKey)}`,
                headline: `${finalScore}/3`,
                subheadline:
                  finalScore === 3
                    ? "A perfect trio!"
                    : "Three quick challenges, same for everyone today.",
                stats: [
                  { label: "Score", value: `${finalScore}/3` },
                  { label: "Daily Trio", value: `#${dailyNumber(todayKey)}` },
                  { label: "Challenges", value: "3" },
                ],
                squares,
                visual: visualQuestion
                  ? {
                      kind: "flag",
                      country: visualQuestion.target,
                      label: visualQuestion.target.name,
                    }
                  : { kind: "world" },
                cta: "Play today's trio",
              }}
            />
          </div>
          <button
            type="button"
            onClick={onExit}
            className="mt-6 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            All game modes
          </button>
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
          <h1 className="inline-flex items-center gap-2 text-3xl font-black tracking-tight text-[var(--text)]">
            <CalendarCheck size={30} className="text-[var(--accent)]" aria-hidden />
            Daily Trio #{dailyNumber(todayKey)}
          </h1>
          <p className="text-[var(--dim)]">
            Three quick challenges in 1:30 — the same for every player today.
          </p>
        </div>
        <span className="flex shrink-0 flex-wrap justify-end gap-2">
          <GameTimer remainingMs={timer.remainingMs} />
          <span className="rounded-full bg-[var(--surface)] px-3 py-1.5 font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
            {index + 1} of 3
          </span>
        </span>
      </div>

      <div className="mt-4 flex gap-1.5" aria-label={`Challenge ${index + 1} of 3`}>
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

      <div
        key={index}
        className="gq-rise mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-6 ring-1 ring-[var(--border)]"
      >
        <MixedQuestionView
          question={q}
          picked={picked}
          onPick={(country) => pick(country.code3)}
        />
        {picked && (
          <button
            type="button"
            onClick={next}
            className="mt-5 w-full rounded-full bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            {index + 1 >= questions.length ? "See my trio result" : "Next challenge"}
          </button>
        )}
      </div>
    </div>
  );
}
