import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Award, Flag, Flame, LogIn, Stamp, Trophy, UserPlus, X } from "lucide-react";
import { actionFields } from "../lib/fields";
import { api, type ApiResponse } from "../api";

const FIELDS = actionFields();
import { Avatar, type Account } from "./Auth";
import { AdSlot, SectionTitle } from "./ui";

type Board = ApiResponse<typeof api, "getLeaderboard">;
type Entry = Board["entries"][number];

const MEDAL_COLORS = ["#d9a400", "#8d99ae", "#b06a2c"];

function EntryRow({ entry, onReport }: { entry: Entry; onReport?: (entry: Entry) => void }) {
  return (
    <li
      aria-current={entry.isMe ? "true" : undefined}
      className={`flex items-center gap-3 rounded-[var(--radius)] px-4 py-3 ring-1 ${
        entry.isMe
          ? "bg-[var(--accent)]/12 ring-2 ring-[var(--accent)]"
          : "bg-[var(--surface)] ring-[var(--border)]"
      }`}
    >
      <span className="flex w-9 shrink-0 items-center justify-center">
        {entry.rank <= 3 ? (
          <span
            aria-label={`Rank ${entry.rank}`}
            className="flex h-8 w-8 items-center justify-center rounded-full font-black text-white"
            style={{ backgroundColor: MEDAL_COLORS[entry.rank - 1] }}
          >
            {entry.rank}
          </span>
        ) : (
          <span className="text-lg font-black">{entry.rank}</span>
        )}
      </span>
      <Avatar name={entry.displayName} size={42} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-black">
          {entry.displayName}
          {entry.isMe && (
            <span className="ml-2 rounded-full bg-[var(--accent)] px-2 py-0.5 align-middle text-xs font-black text-[var(--on-accent)]">
              You
            </span>
          )}
        </span>
        <span className="block truncate text-sm font-semibold text-[var(--dim)]">
          @{entry.username}
        </span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-bold text-[var(--dim)]">
          <span className="inline-flex items-center gap-1">
            <Stamp size={13} aria-hidden /> {entry.stamps}/193
          </span>
          <span className="inline-flex items-center gap-1">
            <Award size={13} aria-hidden /> {entry.badges} badges
          </span>
          <span className="inline-flex items-center gap-1">
            <Flame size={13} aria-hidden /> {entry.streak} day streak
          </span>
          <span>{entry.games} games</span>
        </span>
      </span>
      {onReport && !entry.isMe && (
        <button
          type="button"
          aria-label={`Report name of ${entry.displayName} (@${entry.username})`}
          onClick={() => onReport(entry)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2.5 py-1.5 text-xs font-black text-[var(--dim)] ring-1 ring-[var(--border)] transition hover:text-[var(--text)] hover:ring-[var(--accent)]"
        >
          <Flag size={13} aria-hidden /> Report
        </button>
      )}
      <span className="shrink-0 text-right">
        <span className="block text-xl font-black text-[var(--teal)]">
          {entry.score.toLocaleString("en-US")}
        </span>
        <span className="block text-xs font-bold text-[var(--dim)]">points</span>
      </span>
    </li>
  );
}

export function Leaderboard({
  token,
  account,
  visitorId,
  onAuth,
}: {
  token: string;
  account: Account | null;
  visitorId: string;
  onAuth: (mode: "login" | "register") => void;
}) {
  const [reportTarget, setReportTarget] = useState<Entry | null>(null);
  const [reportReason, setReportReason] = useState<
    "offensive" | "impersonation" | "spam" | "personal-information" | "other"
  >("offensive");
  const [reportDetails, setReportDetails] = useState("");
  const [reportNotice, setReportNotice] = useState("");
  const [reportError, setReportError] = useState("");
  const [reportWorking, setReportWorking] = useState(false);

  async function submitReport(event: FormEvent) {
    event.preventDefault();
    if (!reportTarget || reportWorking) return;
    setReportWorking(true);
    setReportError("");
    try {
      const result = await api.reportName({
        visitorId,
        token: token || undefined,
        username: reportTarget.username,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      if (!result.ok) {
        setReportError(result.message);
        return;
      }
      setReportTarget(null);
      setReportDetails("");
      setReportNotice(result.message);
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : "The report could not be sent — check your connection and try again.",
      );
    } finally {
      setReportWorking(false);
    }
  }
  const board = useQuery({
    queryKey: ["leaderboard", token],
    queryFn: () => api.getLeaderboard(token ? { token } : {}),
  });
  const data = board.data;
  const meOutsideTop =
    data?.me && !data.entries.some((entry) => entry.isMe) ? data.me : null;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <h1 className="flex items-center gap-2.5 text-3xl font-black tracking-tight">
        <Trophy size={32} className="text-[var(--accent)]" aria-hidden /> Leaderboard
      </h1>
      <p className="mt-1 font-medium text-[var(--dim)]">
        Registered players only, ranked by <strong>GeoQuest Score</strong> from real
        games: Daily points as scored; quizzes, Higher or Lower and Border Chain earn
        10 points per correct answer or link (max 300 per game); duels 20 per correct;
        Daily Trio 30 per challenge; Time Attack 5 per correct; World Map Pin points
        divided by 10.
      </p>

      {reportNotice && (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius)] bg-[var(--teal)]/12 px-4 py-3 font-semibold ring-1 ring-[var(--teal)]"
        >
          {reportNotice}
        </p>
      )}

      {!account && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--navy)] px-5 py-4 text-white dark:text-[#0b2a4a]">
          <p className="min-w-0 flex-1">
            <span className="block text-lg font-black">You&apos;re playing as Guest</span>
            <span className="block font-medium opacity-80">
              Create a free account — just a username and password — and your progress
              will appear here.
            </span>
          </p>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => onAuth("register")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <UserPlus size={17} aria-hidden /> Create account
            </button>
            <button
              type="button"
              onClick={() => onAuth("login")}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2.5 font-black ring-1 ring-white/30 transition hover:bg-white/25"
            >
              <LogIn size={17} aria-hidden /> Log in
            </button>
          </span>
        </div>
      )}

      {board.isPending && (
        <p className="py-10 text-center font-bold text-[var(--dim)]">
          Loading the leaderboard…
        </p>
      )}
      {board.isError && (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--red)]/10 px-4 py-3 ring-1 ring-[var(--red)]"
        >
          <p className="min-w-0 flex-1 font-semibold">
            The leaderboard could not be loaded.
          </p>
          <button
            type="button"
            onClick={() => void board.refetch()}
            className="rounded-full bg-[var(--accent)] px-4 py-2 font-black text-[var(--on-accent)]"
          >
            Retry
          </button>
        </div>
      )}

      {data && data.totalPlayers === 0 && (
        <div className="mt-6 rounded-[var(--radius)] bg-[var(--surface)] px-6 py-10 text-center ring-1 ring-[var(--border)]">
          <Trophy size={40} className="mx-auto text-[var(--accent)]" aria-hidden />
          <p className="mt-3 text-xl font-black">No registered players yet</p>
          <p className="mx-auto mt-1 max-w-sm font-medium text-[var(--dim)]">
            Be the first name on the board — create an account and play today&apos;s
            mystery country.
          </p>
          {!account && (
            <button
              type="button"
              onClick={() => onAuth("register")}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <UserPlus size={18} aria-hidden /> Create account
            </button>
          )}
        </div>
      )}

      {data && data.totalPlayers > 0 && (
        <>
          <p className="mt-5 text-sm font-bold text-[var(--dim)]">
            {data.totalPlayers} registered player{data.totalPlayers === 1 ? "" : "s"}
            {data.me
              ? ` · you are #${data.me.rank} with ${data.me.score.toLocaleString("en-US")} points`
              : ""}
          </p>
          <ol className="mt-3 space-y-2">
            {data.entries.map((entry) => (
              <EntryRow key={entry.username} entry={entry} onReport={setReportTarget} />
            ))}
          </ol>
          {meOutsideTop && (
            <div className="mt-5">
              <SectionTitle>Your position</SectionTitle>
              <ol className="mt-3">
                <EntryRow entry={meOutsideTop} />
              </ol>
            </div>
          )}
        </>
      )}


      {reportTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#041426]/72 backdrop-blur-sm sm:items-center sm:p-5"
          role="presentation"
          onClick={() => setReportTarget(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Report name of ${reportTarget.displayName}`}
            className="gq-pop max-h-[96dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pt-5 pb-safe shadow-2xl ring-1 ring-[var(--border)] sm:rounded-3xl sm:py-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black">Report this name</h2>
                <p className="mt-0.5 font-semibold text-[var(--dim)]">
                  {reportTarget.displayName} (@{reportTarget.username}) — reports are
                  private and the player is not notified.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close report form"
                onClick={() => setReportTarget(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] ring-1 ring-[var(--border)]"
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            <form noValidate onSubmit={(event) => void submitReport(event)} className="mt-4 pb-2">
              <label htmlFor="gq-report-reason" className="block font-black">
                Reason
              </label>
              <select
                {...FIELDS.reportName.reason}
                id="gq-report-reason"
                value={reportReason}
                onChange={(event) => setReportReason(event.target.value as typeof reportReason)}
                className="mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 font-semibold ring-2 ring-[var(--border)] outline-none focus:ring-[var(--accent)]"
              >
                <option value="offensive">Offensive or hateful</option>
                <option value="impersonation">Impersonation</option>
                <option value="spam">Spam or advertising</option>
                <option value="personal-information">Contains personal information</option>
                <option value="other">Other</option>
              </select>
              <label htmlFor="gq-report-details" className="mt-4 block font-black">
                Details <span className="font-semibold text-[var(--dim)]">(optional)</span>
              </label>
              <textarea
                {...FIELDS.reportName.details}
                id="gq-report-details"
                value={reportDetails}
                onChange={(event) => setReportDetails(event.target.value)}
                rows={4}
                placeholder="What is wrong with this name?"
                className="mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 font-semibold ring-2 ring-[var(--border)] outline-none focus:ring-[var(--accent)]"
              />
              {reportError && (
                <p
                  role="alert"
                  className="mt-4 rounded-2xl bg-[var(--red)]/10 px-4 py-3 font-semibold ring-1 ring-[var(--red)]"
                >
                  {reportError}
                </p>
              )}
              <button
                type="submit"
                disabled={reportWorking}
                className="mt-5 w-full rounded-full bg-[var(--accent)] px-6 py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110 disabled:opacity-50"
              >
                {reportWorking ? "Sending report…" : "Send report"}
              </button>
            </form>
          </section>
        </div>
      )}

      <div className="mt-8">
        <AdSlot />
      </div>
    </div>
  );
}

/** Top-5 preview for Home, with a guest call to action. */
export function LeaderboardPreview({
  token,
  account,
  onOpen,
  onAuth,
}: {
  token: string;
  account: Account | null;
  onOpen: () => void;
  onAuth: (mode: "login" | "register") => void;
}) {
  const board = useQuery({
    queryKey: ["leaderboard", token],
    queryFn: () => api.getLeaderboard(token ? { token } : {}),
  });
  const data = board.data;
  return (
    <section
      aria-label="Leaderboard preview"
      className="rounded-[var(--radius)] bg-[var(--surface)] px-5 py-5 ring-1 ring-[var(--border)]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-black">
          <Trophy size={22} className="text-[var(--accent)]" aria-hidden /> Leaderboard
        </h2>
        <button
          type="button"
          onClick={onOpen}
          className="rounded-full bg-[var(--surface-alt)] px-4 py-2 font-black ring-1 ring-[var(--border)] transition hover:ring-[var(--accent)]"
        >
          View all
        </button>
      </div>
      {board.isPending && (
        <p className="mt-3 font-semibold text-[var(--dim)]">Loading rankings…</p>
      )}
      {board.isError && (
        <p className="mt-3 font-semibold text-[var(--dim)]">
          Rankings could not be loaded right now.
        </p>
      )}
      {data && data.totalPlayers === 0 && (
        <p className="mt-3 font-semibold text-[var(--dim)]">
          No registered players yet — the first spot is waiting.
        </p>
      )}
      {data && data.entries.length > 0 && (
        <ol className="mt-3 space-y-2">
          {data.entries.slice(0, 5).map((entry) => (
            <EntryRow key={entry.username} entry={entry} />
          ))}
        </ol>
      )}
      {data?.me && (
        <p className="mt-3 font-bold text-[var(--dim)]">
          You are #{data.me.rank} of {data.totalPlayers} with{" "}
          {data.me.score.toLocaleString("en-US")} points.
        </p>
      )}
      {!account && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 font-semibold text-[var(--dim)]">
            Playing as Guest — create a free account to join the board.
          </p>
          <button
            type="button"
            onClick={() => onAuth("register")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            <UserPlus size={17} aria-hidden /> Create account
          </button>
        </div>
      )}
    </section>
  );
}
