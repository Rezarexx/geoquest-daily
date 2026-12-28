import { useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Flag, Heart, RotateCcw, Trophy } from "lucide-react";
import { api } from "../api";
import { COUNTRIES, COUNTRY_BY_NAME, type Country } from "../data/countries";
import { countryMatchesQuery, findCountryByExactName, newClientEventId, normalizeName, shuffle, utcDateKey,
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

const LIVES = 3;
const STARTERS = COUNTRIES.filter((c) => c.neighbors.length >= 3);

function randomStarter(): Country {
  return shuffle(STARTERS)[0] ?? COUNTRIES[0]!;
}

export function BorderChain({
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
  const [chain, setChain] = useState<Country[]>(() => [randomStarter()]);
  const [lives, setLives] = useState(LIVES);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [finished, setFinished] = useState(false);
  const [endReason, setEndReason] = useState("");
  const recordedRef = useRef(false);
  const eventIdRef = useRef(newClientEventId());
  const [saveError, setSaveError] = useState("");
  const ownedBeforeRef = useRef<Set<string>>(stamps);
  const queryClient = useQueryClient();
  const [session, setSession] = useState(0);
  // 4:00 per chain — recalling neighbours gets harder as the chain grows.
  const timer = useCountdownTimer(240 * 1000, !finished, session, () => {
    if (!finished) finish(chain, "Time's up — the chain ends here.");
  });

  const record = useMutation({
    mutationFn: (args: { score: number; detail: string; stampCodes: string[] }) =>
      api.recordResult({
        token: sessionToken(),
        visitorId,
        mode: "borderchain",
        dateKey: utcDateKey(),
        score: args.score,
        total: args.score,
        detail: args.detail,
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

  const tail = chain[chain.length - 1] ?? chain[0]!;
  const links = chain.length - 1;
  const usedCodes = useMemo(() => new Set(chain.map((c) => c.code3)), [chain]);
  const remainingNeighbors = tail.neighbors.filter((name) => {
    const c = COUNTRY_BY_NAME.get(name);
    return c && !usedCodes.has(c.code3);
  }).length;

  const suggestions = useMemo(() => {
    const q = normalizeName(input);
    if (q.length < 2) return [];
    return COUNTRIES.filter(
      (c) => !usedCodes.has(c.code3) && countryMatchesQuery(c, input),
    )
      .sort((a, b) => {
        const aStarts = normalizeName(a.name).startsWith(q) ? 0 : 1;
        const bStarts = normalizeName(b.name).startsWith(q) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, 6);
  }, [input, usedCodes]);

  function finish(finalChain: Country[], reason: string) {
    setFinished(true);
    setEndReason(reason);
    if (!recordedRef.current && !record.isPending) {
      const finalLinks = finalChain.length - 1;
      record.mutate({
        score: finalLinks,
        detail: `${finalLinks} links from ${finalChain[0]?.name ?? ""}`,
        stampCodes: finalChain.slice(1).map((c) => c.code3),
      });
    }
  }

  function submit(country: Country) {
    if (finished) return;
    setInput("");
    if (usedCodes.has(country.code3)) {
      setMessage(`${country.name} is already in your chain — pick a new neighbour.`);
      setShakeKey((k) => k + 1);
      return;
    }
    if (!tail.neighbors.includes(country.name)) {
      const nextLives = lives - 1;
      setLives(nextLives);
      setShakeKey((k) => k + 1);
      if (nextLives <= 0) {
        finish(chain, `${country.name} doesn't border ${tail.name} — out of lives!`);
      } else {
        setMessage(
          `${country.name} doesn't share a land border with ${tail.name}. ${nextLives} ${nextLives === 1 ? "life" : "lives"} left.`,
        );
      }
      return;
    }
    const nextChain = [...chain, country];
    setChain(nextChain);
    const nextRemaining = country.neighbors.filter((name) => {
      const c = COUNTRY_BY_NAME.get(name);
      return c && !nextChain.some((u) => u.code3 === c.code3);
    }).length;
    if (nextRemaining === 0) {
      finish(
        nextChain,
        `Dead end — every neighbour of ${country.name} is already in your chain. What a run!`,
      );
    } else {
      setMessage(
        `Yes! ${tail.name} → ${country.name}. Now find a neighbour of ${country.name} (${nextRemaining} unused ${nextRemaining === 1 ? "option" : "options"}).`,
      );
    }
  }

  function onSubmitForm(e: FormEvent) {
    e.preventDefault();
    const q = normalizeName(input);
    if (!q) return;
    const exact = findCountryByExactName(input);
    if (exact) {
      submit(exact);
    } else {
      setMessage(
        suggestions.length
          ? "Tap the exact country from the suggestions — a partial name will not cost a life."
          : "No country matches that name — check the spelling or tap a suggestion.",
      );
      setShakeKey((k) => k + 1);
    }
  }

  function restart() {
    recordedRef.current = false;
    eventIdRef.current = newClientEventId();
    setSaveError("");
    ownedBeforeRef.current = stamps;
    setChain([randomStarter()]);
    setLives(LIVES);
    setInput("");
    setMessage("");
    setFinished(false);
    setEndReason("");
    setSession((s) => s + 1);
  }

  if (finished) {
    const isBest = best === null || links > best;
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="gq-pop rounded-[var(--radius)] bg-[var(--surface)] px-6 py-8 text-center ring-1 ring-[var(--border)]">
          <Trophy size={44} className="mx-auto text-[var(--accent)]" aria-hidden />
          <h1 className="mt-3 text-3xl font-black text-[var(--text)]">
            Border Chain: {links} link{links === 1 ? "" : "s"}
          </h1>
          <p className="mt-1 font-semibold text-[var(--dim)]">
            {endReason}
            {isBest && links > 0
              ? " New personal best!"
              : best !== null
                ? ` Personal best: ${best} links.`
                : ""}
          </p>
          <p className="mt-3 flex justify-center">
            <GameTimer
              remainingMs={timer.remainingMs}
              label={timer.expired ? "Time's up" : "Time left"}
            />
          </p>
          <ol className="mt-5 flex flex-wrap items-center justify-center gap-1.5">
            {chain.map((c, i) => (
              <li key={c.code3} className="flex items-center gap-1.5">
                {i > 0 && <ArrowRight size={15} className="text-[var(--dim)]" aria-hidden />}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] py-1 pr-2.5 pl-1 text-sm font-bold text-[var(--text)] ring-1 ring-[var(--border)]">
                  <FlagImg country={c} decorative className="h-4 w-6" /> {c.name}
                </span>
              </li>
            ))}
          </ol>
          <div className="mx-auto mt-5 max-w-md text-left">
            <StampNotice
              earnedCodes={chain.slice(1).map((c) => c.code3)}
              ownedBefore={ownedBeforeRef.current}
            />
          </div>
          <SaveNotice
            error={saveError}
            saving={record.isPending}
            onRetry={() =>
              record.mutate({
                score: links,
                detail: `${links} links from ${chain[0]?.name ?? ""}`,
                stampCodes: chain.slice(1).map((c) => c.code3),
              })
            }
          />
          <div className="mt-6 flex justify-center">
            <ShareButtons
              text={`GeoQuest Border Chain: I crossed ${links} border${links === 1 ? "" : "s"} from ${chain[0]?.name} to ${tail.name} (${chain.map((c) => c.name).join(" → ")}). How long can your chain get?`}
              card={{
                title: "Border Chain",
                headline: `${links} border${links === 1 ? "" : "s"} crossed`,
                subheadline: chain.map((c) => c.name).join(" → "),
                stats: [
                  { label: "Links", value: String(links) },
                  { label: "Countries", value: String(chain.length) },
                  { label: "Personal best", value: String(Math.max(best ?? 0, links)) },
                ],
                visual: { kind: "flag", country: tail, label: tail.name },
                cta: "How long is your chain?",
              }}
            />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={restart}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <RotateCcw size={18} aria-hidden /> New chain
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

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
            Border Chain
          </h1>
          <p className="text-[var(--dim)]">
            Hop from country to neighbouring country in 4:00. How long can your chain get?
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span
            className="inline-flex items-center gap-1"
            aria-label={`${lives} of ${LIVES} lives left`}
          >
            {Array.from({ length: LIVES }, (_, i) => (
              <Heart
                key={i}
                size={20}
                aria-hidden
                className={i < lives ? "fill-[var(--red)] text-[var(--red)]" : "text-[var(--border)]"}
              />
            ))}
          </span>
          <span className="rounded-full bg-[var(--surface)] px-3 py-1 text-sm font-bold whitespace-nowrap text-[var(--text)] ring-1 ring-[var(--border)]">
            {links} link{links === 1 ? "" : "s"}
            {best !== null ? ` · best ${best}` : ""}
          </span>
          <GameTimer remainingMs={timer.remainingMs} />
        </div>
      </div>

      <div className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-5 ring-1 ring-[var(--border)]">
        <ol className="flex flex-wrap items-center gap-1.5" aria-label="Your chain so far">
          {chain.map((c, i) => (
            <li key={c.code3} className="flex items-center gap-1.5">
              {i > 0 && <ArrowRight size={15} className="text-[var(--dim)]" aria-hidden />}
              <span
                className={`inline-flex items-center gap-1.5 rounded-full py-1.5 pr-3 pl-1.5 text-sm font-bold ring-1 ${
                  i === chain.length - 1
                    ? "bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]"
                    : "bg-[var(--surface-alt)] text-[var(--text)] ring-[var(--border)]"
                }`}
              >
                <FlagImg country={c} decorative className="h-4 w-6" /> {c.name}
              </span>
            </li>
          ))}
        </ol>

        <h2 className="mt-5 text-center text-xl font-black text-[var(--text)]">
          Which country borders {tail.name}?
        </h2>
        <p className="mt-1 text-center text-sm font-semibold text-[var(--dim)]">
          {tail.name} has {tail.neighbors.length} land neighbour
          {tail.neighbors.length === 1 ? "" : "s"} · {remainingNeighbors} not yet in your
          chain. A wrong guess costs a life.
        </p>

        <form onSubmit={onSubmitForm} className="mt-4" key={shakeKey}>
          <div className={shakeKey > 0 && message ? "gq-shake" : ""}>
            <label htmlFor="border-chain-input" className="sr-only">
              Type a neighbouring country of {tail.name}
            </label>
            <input
              id="border-chain-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Neighbour of ${tail.name}…`}
              autoComplete="off"
              autoCapitalize="words"
              className="w-full rounded-full bg-[var(--surface-alt)] px-5 py-3.5 text-base font-bold text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
            />
          </div>
          {suggestions.length > 0 && (
            <ul className="mt-2 space-y-1.5" aria-label="Country suggestions">
              {suggestions.map((c) => (
                <li key={c.code3}>
                  <button
                    type="button"
                    onClick={() => submit(c)}
                    className="flex w-full items-center gap-2.5 rounded-[var(--radius)] bg-[var(--surface-alt)] px-4 py-2.5 text-left font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
                  >
                    <FlagImg country={c} decorative className="h-5 w-8 shrink-0" />
                    {c.name}
                    <span className="ml-auto text-sm font-semibold text-[var(--dim)]">
                      {c.subregion}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button
            type="submit"
            className="mt-3 w-full rounded-full bg-[var(--accent)] py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            Cross this border
          </button>
        </form>

        {message && (
          <p role="status" className="mt-4 text-center font-semibold text-[var(--text)]">
            {message}
          </p>
        )}

        <button
          type="button"
          onClick={() => finish(chain, "You ended the chain here.")}
          className="mx-auto mt-4 flex items-center gap-1.5 rounded-full px-4 py-2 font-bold text-[var(--dim)] ring-1 ring-[var(--border)] transition hover:text-[var(--text)]"
        >
          <Flag size={16} aria-hidden /> End chain &amp; bank my score
        </button>
      </div>
    </div>
  );
}
