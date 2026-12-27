import { useEffect, useState, type FormEvent } from "react";
import {
  Award,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  Stamp,
  Trash2,
  Trophy,
  UserPlus,
  X,
} from "lucide-react";
import { actionFields } from "../lib/fields";
import { api, type ApiResponse } from "../api";

const FIELDS = actionFields();

export type Account = ApiResponse<typeof api, "me">["account"] & object;

const AVATAR_COLORS = [
  "#087f7f",
  "#ff7a1a",
  "#7c4dff",
  "#c93a32",
  "#147a49",
  "#0b6fa4",
  "#b03060",
  "#8a6d00",
];

export function Avatar({
  name,
  size = 40,
}: {
  name: string;
  size?: number;
}) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const color = AVATAR_COLORS[hash % AVATAR_COLORS.length] ?? AVATAR_COLORS[0];
  const initial = (name.trim().charAt(0) || "?").toUpperCase();
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-full font-black text-white"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: Math.round(size * 0.45),
      }}
    >
      {initial}
    </span>
  );
}

export interface AuthSuccess {
  token: string;
  account: Account;
  guestGames: number;
  guestStamps: number;
  guestBelongsToAnotherAccount: boolean;
  registered: boolean;
  claimedGames: number;
}

export function AuthModal({
  initialMode,
  guestId,
  guestGames,
  guestStamps,
  onClose,
  onSuccess,
}: {
  initialMode: "login" | "register";
  guestId: string;
  guestGames: number;
  guestStamps: number;
  onClose: () => void;
  onSuccess: (result: AuthSuccess) => void;
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  // Anti-bot: server-issued single-use form token + hidden honeypot field.
  const [formToken, setFormToken] = useState("");
  const [website, setWebsite] = useState("");
  const [challenge, setChallenge] = useState<{ token: string; question: string } | null>(
    null,
  );
  const [challengeAnswer, setChallengeAnswer] = useState("");

  async function refreshFormToken() {
    try {
      const result = await api.getAuthForm({});
      setFormToken(result.formToken);
    } catch {
      setFormToken("");
    }
  }

  useEffect(() => {
    void refreshFormToken();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    const name = username.trim();
    if (mode === "register" && !/^[A-Za-z0-9_]{3,20}$/.test(name)) {
      setError("Username must be 3–20 characters: letters, numbers or underscores.");
      return;
    }
    if (!name) {
      setError("Enter your username.");
      return;
    }
    if (mode === "register" && password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (!formToken) {
      setError("The secure form is still loading — wait a moment and try again.");
      void refreshFormToken();
      return;
    }
    if (challenge && !challengeAnswer.trim()) {
      setError("Please answer the human check question.");
      return;
    }
    setError("");
    setWorking(true);
    const antiBot = {
      formToken,
      website,
      challengeToken: challenge?.token,
      challengeAnswer: challenge ? challengeAnswer.trim() : undefined,
    };
    try {
      const result =
        mode === "register"
          ? await api.register({
              visitorId: guestId,
              username: name,
              displayName: displayName.trim() || undefined,
              password,
              ...antiBot,
            })
          : await api.login({
              visitorId: guestId,
              username: name,
              password,
              ...antiBot,
            });
      if (!result.ok || !result.token || !result.account) {
        setError(result.message || "Something went wrong. Please try again.");
        setChallenge(result.challenge);
        setChallengeAnswer("");
        await refreshFormToken();
        return;
      }
      onSuccess({
        token: result.token,
        account: result.account,
        guestGames: result.guestGames,
        guestStamps: result.guestStamps,
        guestBelongsToAnotherAccount: result.guestBelongsToAnotherAccount,
        registered: mode === "register",
        claimedGames: result.claimedGames,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong — check your connection and try again.",
      );
      await refreshFormToken();
    } finally {
      setWorking(false);
    }
  }

  const inputClass =
    "mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none focus:ring-[var(--accent)]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#041426]/72 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={mode === "register" ? "Create your GeoQuest account" : "Log in to GeoQuest"}
        className="gq-pop max-h-[96dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pt-5 pb-safe shadow-2xl ring-1 ring-[var(--border)] sm:rounded-3xl sm:py-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black">
              {mode === "register" ? "Create your account" : "Welcome back"}
            </h2>
            <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
              {mode === "register"
                ? "Just a username and password — no email, no phone, no verification."
                : "Log in to keep your progress and your leaderboard place."}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] ring-1 ring-[var(--border)]"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        <div
          className="mt-4 grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-alt)] p-1 ring-1 ring-[var(--border)]"
          role="group"
          aria-label="Log in or create account"
        >
          {(
            [
              ["login", "Log in"],
              ["register", "Create account"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => {
                setMode(value);
                setError("");
              }}
              className={`rounded-full px-3 py-2.5 font-black transition ${
                mode === value
                  ? "bg-[var(--navy)] text-white dark:text-[#0b2a4a]"
                  : "text-[var(--dim)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "register" && guestGames > 0 && (
          <p className="mt-4 rounded-2xl bg-[var(--teal)]/12 px-4 py-3 font-semibold ring-1 ring-[var(--teal)]">
            Your guest progress ({guestGames} game{guestGames === 1 ? "" : "s"}
            {guestStamps > 0
              ? `, ${guestStamps} passport stamp${guestStamps === 1 ? "" : "s"}`
              : ""}
            ) moves into your new account — nothing is lost.
          </p>
        )}

        <form noValidate onSubmit={(event) => void submit(event)} className="relative mt-4 pb-2">
          <label htmlFor="gq-username" className="block font-black">
            Username
          </label>
          <input
            {...FIELDS.register.username}
            id="gq-username"
            type="text"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="e.g. map_master"
            className={inputClass}
          />
          {mode === "register" && (
            <>
              <label htmlFor="gq-display-name" className="mt-4 block font-black">
                Display name <span className="font-semibold text-[var(--dim)]">(optional)</span>
              </label>
              <input
                {...FIELDS.register.displayName}
                id="gq-display-name"
                type="text"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                autoComplete="nickname"
                placeholder="Shown on the leaderboard"
                className={inputClass}
              />
            </>
          )}
          <label htmlFor="gq-password" className="mt-4 block font-black">
            Password
          </label>
          <div className="relative">
            <input
              {...FIELDS.register.password}
              id="gq-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              placeholder={mode === "register" ? "Minimal 8 karakter" : "Your password"}
              className={`${inputClass} pr-14`}
            />
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              onClick={() => setShowPassword((v) => !v)}
              className="absolute top-1/2 right-2 flex h-10 w-10 -translate-y-1/3 items-center justify-center rounded-full text-[var(--dim)]"
            >
              {showPassword ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          </div>

          {mode === "register" && (
            <p className="mt-1.5 text-sm font-semibold text-[var(--dim)]">
              Minimal 8 karakter.
            </p>
          )}

          {/* Honeypot: hidden from people, tempting for bots. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
            <label htmlFor="gq-website">Website</label>
            <input
              {...FIELDS.register.website}
              id="gq-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
            />
          </div>

          {challenge && (
            <div className="mt-4 rounded-2xl bg-[var(--surface-alt)] px-4 py-3 ring-1 ring-[var(--border)]">
              <label htmlFor="gq-challenge" className="block font-black">
                Human check: {challenge.question}
              </label>
              <input
                {...FIELDS.register.challengeAnswer}
                id="gq-challenge"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={challengeAnswer}
                onChange={(event) => setChallengeAnswer(event.target.value)}
                placeholder="Your answer"
                className={inputClass}
              />
              <p className="mt-1.5 text-sm font-semibold text-[var(--dim)]">
                This keeps bots out. The question expires in 5 minutes.
              </p>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-2xl bg-[var(--red)]/10 px-4 py-3 font-semibold ring-1 ring-[var(--red)]"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={working || !formToken}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3.5 text-lg font-black text-[var(--on-accent)] transition hover:brightness-110 disabled:opacity-50"
          >
            {mode === "register" ? (
              <UserPlus size={20} aria-hidden />
            ) : (
              <LogIn size={20} aria-hidden />
            )}
            {working
              ? mode === "register"
                ? "Creating account…"
                : "Logging in…"
              : !formToken
                ? "Preparing secure form…"
                : mode === "register"
                  ? "Create account"
                  : "Log in"}
          </button>
          <p className="mt-3 text-center text-sm font-semibold text-[var(--dim)]">
            {mode === "register"
              ? "Your username and display name are public on the leaderboard. No offensive, impersonating or reserved names, and no links or contact details. Registered players unlock every mode; guests can keep playing the four basic modes."
              : "No account yet? Switch to “Create account” — it takes seconds."}
          </p>
        </form>
      </section>
    </div>
  );
}

export function MergePrompt({
  guestGames,
  guestStamps,
  working,
  error,
  onMerge,
  onKeepSeparate,
}: {
  guestGames: number;
  guestStamps: number;
  working: boolean;
  error: string;
  onMerge: () => void;
  onKeepSeparate: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#041426]/72 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Move guest progress into your account"
        className="gq-pop w-full max-w-md rounded-t-3xl bg-[var(--surface)] px-5 pt-5 pb-safe shadow-2xl ring-1 ring-[var(--border)] sm:rounded-3xl sm:py-6"
      >
        <h2 className="text-2xl font-black">Move your guest progress?</h2>
        <p className="mt-2 font-medium text-[var(--dim)]">
          This browser has guest progress: {guestGames} game{guestGames === 1 ? "" : "s"}
          {guestStamps > 0
            ? ` and ${guestStamps} passport stamp${guestStamps === 1 ? "" : "s"}`
            : ""}
          . Move it into your account so your streak, stamps, badges and records all
          count together? Nothing will be duplicated.
        </p>
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-[var(--red)]/10 px-4 py-3 font-semibold ring-1 ring-[var(--red)]"
          >
            {error}
          </p>
        )}
        <div className="mt-5 grid grid-cols-1 gap-2 pb-2">
          <button
            type="button"
            disabled={working}
            onClick={onMerge}
            className="rounded-full bg-[var(--accent)] px-6 py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110 disabled:opacity-50"
          >
            {working ? "Moving progress…" : "Move progress into my account"}
          </button>
          <button
            type="button"
            disabled={working}
            onClick={onKeepSeparate}
            className="rounded-full bg-[var(--surface-alt)] px-6 py-3.5 font-black ring-1 ring-[var(--border)] disabled:opacity-50"
          >
            Keep guest progress separate
          </button>
        </div>
      </section>
    </div>
  );
}

export function AccountModal({
  account,
  token,
  streak,
  stamps,
  badgesUnlocked,
  badgesTotal,
  onClose,
  onLeaderboard,
  onLogout,
  loggingOut,
  onAccountChange,
  onSignedOutEverywhere,
  onDeleted,
}: {
  account: Account;
  token: string;
  streak: number;
  stamps: number;
  badgesUnlocked: number;
  badgesTotal: number;
  onClose: () => void;
  onLeaderboard: () => void;
  onLogout: () => void;
  loggingOut: boolean;
  onAccountChange: (account: Account) => void;
  onSignedOutEverywhere: () => void;
  onDeleted: () => void;
}) {
  const [displayName, setDisplayName] = useState(account.displayName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [understandsDelete, setUnderstandsDelete] = useState(false);
  const [exportData, setExportData] = useState<{ filename: string; json: string } | null>(
    null,
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const inputClass =
    "mt-1.5 w-full rounded-2xl bg-[var(--surface-alt)] px-4 py-3 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none focus:ring-[var(--accent)]";
  const sectionClass =
    "rounded-2xl bg-[var(--surface-alt)] px-4 py-4 ring-1 ring-[var(--border)]";

  function fail(err: unknown, fallback: string) {
    setNotice("");
    setError(err instanceof Error ? err.message : fallback);
  }

  async function saveDisplayName(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    if (!displayName.trim()) {
      setError("Display name must be 1–24 characters.");
      return;
    }
    setWorking("display-name");
    setError("");
    setNotice("");
    try {
      const result = await api.updateDisplayName({
        token,
        displayName: displayName.trim(),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onAccountChange(result.account);
      setDisplayName(result.account.displayName);
      setNotice(result.message);
    } catch (err) {
      fail(err, "Display name could not be saved — check your connection and try again.");
    } finally {
      setWorking("");
    }
  }

  async function savePassword(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New password and confirmation do not match.");
      return;
    }
    setWorking("password");
    setError("");
    setNotice("");
    try {
      const result = await api.changePassword({
        token,
        currentPassword,
        newPassword,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setNotice(result.message);
    } catch (err) {
      fail(err, "Password could not be changed — check your connection and try again.");
    } finally {
      setWorking("");
    }
  }

  async function signOutEverywhere() {
    if (working) return;
    setWorking("logout-all");
    setError("");
    setNotice("");
    try {
      await api.logoutAllSessions({ token });
      onSignedOutEverywhere();
    } catch (err) {
      fail(err, "Sessions could not be ended — check your connection and try again.");
      setWorking("");
    }
  }

  async function loadExport() {
    if (exportData) return exportData;
    const result = await api.exportAccountData({ token });
    const data = { filename: result.filename, json: result.json };
    setExportData(data);
    return data;
  }

  async function downloadExport() {
    if (working) return;
    setWorking("export");
    setError("");
    setNotice("");
    try {
      const data = await loadExport();
      const blob = new Blob([data.json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = data.filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Your account data download has started.");
    } catch (err) {
      fail(err, "Account data could not be prepared — check your connection and try again.");
    } finally {
      setWorking("");
    }
  }

  async function copyExport() {
    if (working) return;
    setWorking("copy-export");
    setError("");
    setNotice("");
    try {
      const data = await loadExport();
      await navigator.clipboard.writeText(data.json);
      setNotice("Account data copied as JSON.");
    } catch (err) {
      fail(err, "Copy failed on this device. Use Download JSON instead.");
    } finally {
      setWorking("");
    }
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault();
    if (working) return;
    if (!deletePassword) {
      setError("Enter your password to confirm account deletion.");
      return;
    }
    if (deleteConfirmation !== "DELETE") {
      setError("Type DELETE to confirm permanent account deletion.");
      return;
    }
    if (!understandsDelete) {
      setError("Tick the box confirming you understand deletion is permanent.");
      return;
    }
    setWorking("delete");
    setError("");
    setNotice("");
    try {
      const result = await api.deleteAccount({
        token,
        password: deletePassword,
        confirmation: "DELETE",
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onDeleted();
    } catch (err) {
      fail(err, "Account could not be deleted — check your connection and try again.");
    } finally {
      setWorking("");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#041426]/72 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Your GeoQuest account settings"
        className="gq-pop max-h-[96dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pt-5 pb-safe shadow-2xl ring-1 ring-[var(--border)] sm:rounded-3xl sm:py-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={account.displayName} size={52} />
            <div className="min-w-0">
              <h2 className="truncate text-2xl font-black">{account.displayName}</h2>
              <p className="font-semibold break-words text-[var(--dim)]">
                @{account.username} · registered player
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close account settings"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] ring-1 ring-[var(--border)]"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            { icon: Flame, value: `${streak}`, label: "day streak" },
            { icon: Stamp, value: `${stamps}/193`, label: "stamps" },
            { icon: Award, value: `${badgesUnlocked}/${badgesTotal}`, label: "badges" },
          ].map(({ icon: Icon, value, label }) => (
            <div
              key={label}
              className="rounded-2xl bg-[var(--surface-alt)] px-2 py-3 ring-1 ring-[var(--border)]"
            >
              <Icon size={20} className="mx-auto text-[var(--accent)]" aria-hidden />
              <p className="mt-1 font-black">{value}</p>
              <p className="text-xs font-bold text-[var(--dim)]">{label}</p>
            </div>
          ))}
        </div>

        {notice && (
          <p
            role="status"
            className="mt-4 rounded-2xl bg-[var(--teal)]/12 px-4 py-3 font-semibold ring-1 ring-[var(--teal)]"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 rounded-2xl bg-[var(--red)]/10 px-4 py-3 font-semibold ring-1 ring-[var(--red)]"
          >
            {error}
          </p>
        )}

        <div className="mt-5 space-y-3 pb-2">
          <button
            type="button"
            onClick={onLeaderboard}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-6 py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            <Trophy size={19} aria-hidden /> View leaderboard
          </button>

          <form noValidate onSubmit={(event) => void saveDisplayName(event)} className={sectionClass}>
            <h3 className="font-black">Display name</h3>
            <p className="mt-1 text-sm font-medium text-[var(--dim)]">
              Shown publicly on the leaderboard with @{account.username}. No links,
              contact details or offensive language.
            </p>
            <label htmlFor="gq-settings-display-name" className="mt-3 block font-black">
              New display name
            </label>
            <input
              {...FIELDS.updateDisplayName.displayName}
              id="gq-settings-display-name"
              aria-label="New display name"
              type="text"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              autoComplete="nickname"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={working !== ""}
              className="mt-3 rounded-full bg-[var(--navy)] px-5 py-2.5 font-black text-white transition hover:brightness-125 disabled:opacity-50 dark:text-[#0b2a4a]"
            >
              {working === "display-name" ? "Saving…" : "Save display name"}
            </button>
          </form>

          <form noValidate onSubmit={(event) => void savePassword(event)} className={sectionClass}>
            <h3 className="flex items-center gap-2 font-black">
              <KeyRound size={18} aria-hidden /> Change password
            </h3>
            <p className="mt-1 text-sm font-medium text-[var(--dim)]">
              Minimum 8 characters. Changing it signs out every other session.
            </p>
            <label htmlFor="gq-current-password" className="mt-3 block font-black">
              Current password
            </label>
            <input
              {...FIELDS.changePassword.currentPassword}
              id="gq-current-password"
              aria-label="Current password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
            />
            <label htmlFor="gq-new-password" className="mt-3 block font-black">
              New password
            </label>
            <input
              {...FIELDS.changePassword.newPassword}
              id="gq-new-password"
              aria-label="New password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              className={inputClass}
            />
            <label htmlFor="gq-confirm-password" className="mt-3 block font-black">
              Confirm new password
            </label>
            <input
              id="gq-confirm-password"
              aria-label="Confirm new password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
            <button
              type="submit"
              disabled={working !== ""}
              className="mt-3 rounded-full bg-[var(--navy)] px-5 py-2.5 font-black text-white transition hover:brightness-125 disabled:opacity-50 dark:text-[#0b2a4a]"
            >
              {working === "password" ? "Changing…" : "Change password"}
            </button>
          </form>

          <section className={sectionClass} aria-label="Your data">
            <h3 className="font-black">Your data</h3>
            <p className="mt-1 text-sm font-medium text-[var(--dim)]">
              Download or copy a JSON copy of your account, results, stamps, badges,
              pins, duels, reports and contact messages. Password and session hashes
              are never included.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={working !== ""}
                onClick={() => void downloadExport()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--navy)] px-5 py-2.5 font-black text-white transition hover:brightness-125 disabled:opacity-50 dark:text-[#0b2a4a]"
              >
                <Download size={17} aria-hidden />
                {working === "export" ? "Preparing…" : "Download JSON"}
              </button>
              <button
                type="button"
                disabled={working !== ""}
                onClick={() => void copyExport()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-5 py-2.5 font-black ring-1 ring-[var(--border)] disabled:opacity-50"
              >
                <Copy size={17} aria-hidden />
                {working === "copy-export" ? "Copying…" : "Copy JSON"}
              </button>
            </div>
          </section>

          <section className={sectionClass} aria-label="Sessions">
            <h3 className="flex items-center gap-2 font-black">
              <ShieldCheck size={18} aria-hidden /> Sessions
            </h3>
            <p className="mt-1 text-sm font-medium text-[var(--dim)]">
              Log out of this browser, or sign out everywhere if you used a shared
              device.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loggingOut || working !== ""}
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-5 py-2.5 font-black ring-1 ring-[var(--border)] disabled:opacity-50"
              >
                <LogOut size={17} aria-hidden /> {loggingOut ? "Logging out…" : "Log out"}
              </button>
              <button
                type="button"
                disabled={loggingOut || working !== ""}
                onClick={() => void signOutEverywhere()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-5 py-2.5 font-black ring-1 ring-[var(--border)] disabled:opacity-50"
              >
                <ShieldCheck size={17} aria-hidden />
                {working === "logout-all" ? "Signing out…" : "Sign out everywhere"}
              </button>
            </div>
          </section>

          <form
            noValidate
            onSubmit={(event) => void deleteAccount(event)}
            className="rounded-2xl bg-[var(--red)]/8 px-4 py-4 ring-1 ring-[var(--red)]"
          >
            <h3 className="flex items-center gap-2 font-black">
              <Trash2 size={18} aria-hidden /> Delete account
            </h3>
            <p className="mt-1 text-sm font-medium text-[var(--dim)]">
              Permanently deletes your account, results, streak, stamps, badges,
              pins, sessions and leaderboard entry. Duel opponents keep an
              anonymised “Deleted player” record. This cannot be undone.
            </p>
            <label htmlFor="gq-delete-password" className="mt-3 block font-black">
              Password
            </label>
            <input
              {...FIELDS.deleteAccount.password}
              id="gq-delete-password"
              aria-label="Password to confirm account deletion"
              type="password"
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
            />
            <label htmlFor="gq-delete-confirmation" className="mt-3 block font-black">
              Type DELETE to confirm
            </label>
            <input
              {...FIELDS.deleteAccount.confirmation}
              id="gq-delete-confirmation"
              aria-label="Type DELETE to confirm"
              type="text"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              className={inputClass}
            />
            <label className="mt-3 flex items-start gap-2 font-semibold">
              <input
                type="checkbox"
                checked={understandsDelete}
                onChange={(event) => setUnderstandsDelete(event.target.checked)}
                className="mt-1 h-5 w-5 shrink-0"
              />
              <span>I understand my account and progress will be permanently deleted.</span>
            </label>
            <button
              type="submit"
              disabled={working !== ""}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--red)] px-5 py-2.5 font-black text-white transition hover:brightness-110 disabled:opacity-50"
            >
              <Trash2 size={17} aria-hidden />
              {working === "delete" ? "Deleting…" : "Delete my account"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}

/** Guest / account status strip used on Home, Passport and Records. */
export function IdentityBanner({
  account,
  onAuth,
  onLeaderboard,
}: {
  account: Account | null;
  onAuth: (mode: "login" | "register") => void;
  onLeaderboard: () => void;
}) {
  if (account) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 ring-1 ring-[var(--border)]">
        <Avatar name={account.displayName} size={44} />
        <p className="min-w-0 flex-1">
          <span className="block truncate font-black">
            Playing as {account.displayName}
          </span>
          <span className="block text-sm font-semibold text-[var(--dim)]">
            @{account.username} · your progress counts on the leaderboard
          </span>
        </p>
        <button
          type="button"
          onClick={onLeaderboard}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--navy)] px-4 py-2.5 font-black text-white transition hover:brightness-125 dark:text-[#0b2a4a]"
        >
          <Trophy size={17} aria-hidden /> Leaderboard
        </button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 ring-1 ring-[var(--border)]">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] font-black text-[var(--dim)] ring-1 ring-[var(--border)]">
        G
      </span>
      <p className="min-w-0 flex-1">
        <span className="block font-black">Playing as Guest</span>
        <span className="block text-sm font-semibold text-[var(--dim)]">
          Guests can play Mystery Country, Flag Quiz, Capital Quiz and Higher or
          Lower. Create a free account to unlock every mode, Passport &amp; Badges
          and a leaderboard place — your guest progress moves with you.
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
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-4 py-2.5 font-black ring-1 ring-[var(--border)]"
        >
          <LogIn size={17} aria-hidden /> Log in
        </button>
      </span>
    </div>
  );
}
