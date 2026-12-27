import { Check, X } from "lucide-react";
import type { Country } from "../data/countries";
import {
  MIXED_KIND_LABEL,
  fmtNumber,
  fmtPopulation,
  mixedExplanation,
  mixedQuestionText,
  type MixedQuestion,
} from "../lib/game";
import { FlagImg, OutlineSvg } from "./ui";

/**
 * One mixed question (flag / capital / outline / higher-or-lower), shared by
 * Challenge a Friend and Time Attack. The parent owns the picked state.
 */
export function MixedQuestionView({
  question,
  picked,
  onPick,
  compact = false,
}: {
  question: MixedQuestion;
  /** code3 of the picked option, or null while unanswered. */
  picked: string | null;
  onPick: (country: Country) => void;
  compact?: boolean;
}) {
  const q = question;
  const figure = (c: Country) =>
    q.metric === "population"
      ? `${fmtPopulation(c.population)} people`
      : `${fmtNumber(c.area)} km²`;

  return (
    <div>
      <p className="text-center text-xs font-black tracking-[0.18em] text-[var(--teal)] uppercase">
        {MIXED_KIND_LABEL[q.kind]}
      </p>

      {q.kind === "flag" && (
        <FlagImg
          country={q.target}
          decorative
          className={`mx-auto mt-3 shadow-lg ${compact ? "h-28 w-44" : "h-36 w-56 sm:h-44 sm:w-64"}`}
        />
      )}
      {q.kind === "capital" && (
        <FlagImg
          country={q.target}
          decorative
          className={`mx-auto mt-3 shadow ${compact ? "h-20 w-32" : "h-24 w-36"}`}
        />
      )}
      {q.kind === "outline" && (
        <OutlineSvg
          country={q.target}
          decorative
          className={`mx-auto mt-2 max-w-full ${compact ? "h-36 w-36" : "h-48 w-48"}`}
        />
      )}

      <h2
        className={`mt-4 text-center font-black text-[var(--text)] ${
          compact ? "text-lg" : "text-xl sm:text-2xl"
        }`}
      >
        {mixedQuestionText(q)}
      </h2>

      {q.kind === "higherlower" ? (
        <div className="mt-5 grid grid-cols-2 gap-3">
          {q.options.map((c) => {
            const isTarget = c.code3 === q.target.code3;
            const isPicked = picked === c.code3;
            let cls =
              "bg-[var(--surface-alt)] ring-[var(--border)] hover:ring-[var(--accent)]";
            if (picked && isTarget) cls = "bg-[var(--green)]/15 ring-[var(--green)]";
            else if (picked && isPicked) cls = "bg-[var(--red)]/10 ring-[var(--red)]";
            else if (picked) cls = "bg-[var(--surface-alt)] ring-[var(--border)] opacity-70";
            return (
              <button
                key={c.code3}
                type="button"
                disabled={picked !== null}
                onClick={() => onPick(c)}
                aria-label={`Pick ${c.name}`}
                className={`rounded-[var(--radius)] px-3 py-4 text-center ring-2 transition ${cls}`}
              >
                <FlagImg country={c} decorative className="mx-auto h-16 w-24 shadow" />
                <span className="mt-2 block text-lg font-black text-[var(--text)]">
                  {c.name}
                </span>
                {picked ? (
                  <span
                    className={`mt-0.5 inline-flex items-center gap-1 font-black ${
                      isTarget ? "text-[var(--green)]" : "text-[var(--dim)]"
                    }`}
                  >
                    {isTarget ? (
                      <Check size={17} aria-hidden />
                    ) : isPicked ? (
                      <X size={17} aria-hidden />
                    ) : null}
                    {figure(c)}
                  </span>
                ) : (
                  <span className="mt-0.5 block font-bold text-[var(--dim)]">
                    {q.metric === "population" ? "How many people?" : "How big?"}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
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
            else if (picked)
              cls = "bg-[var(--surface-alt)] text-[var(--dim)] ring-[var(--border)]";
            return (
              <button
                key={c.code3}
                type="button"
                disabled={picked !== null}
                onClick={() => onPick(c)}
                className={`flex items-center gap-2.5 rounded-[var(--radius)] px-4 text-left font-bold ring-2 transition ${
                  compact ? "py-3" : "py-3.5"
                } ${cls}`}
              >
                {q.kind !== "capital" && picked && (
                  <FlagImg country={c} decorative className="h-6 w-9 shrink-0" />
                )}
                <span className="min-w-0 flex-1">
                  {q.kind === "capital" ? c.capital : c.name}
                </span>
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
      )}

      {picked && (
        <p
          role="status"
          className={`gq-rise mt-4 text-center font-bold ${
            picked === q.target.code3 ? "text-[var(--green)]" : "text-[var(--red)]"
          }`}
        >
          {picked === q.target.code3 ? "Correct! " : "Not quite. "}
          <span className="font-semibold text-[var(--text)]">{mixedExplanation(q)}</span>
        </p>
      )}
    </div>
  );
}
