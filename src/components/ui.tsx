import { useEffect, useRef, useState, type ReactNode } from "react";
import { Copy, Download, RotateCcw, Share2, Stamp, Timer, X } from "lucide-react";
import { COUNTRY_BY_CODE3, type Country } from "../data/countries";
import { FLAGS } from "../data/flags";
import { OUTLINES } from "../data/outlines";
import { fmtNumber, fmtPopulation, safeStorageGet } from "../lib/game";
import {
  SHARE_FORMATS,
  canvasToBlob,
  renderShareCard,
  shareFileName,
  type ShareCardSpec,
  type ShareFormat,
} from "../lib/shareCard";

/** Format an elapsed duration as mm:ss (minutes may exceed 59). */
export function fmtElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Shared countdown game timer: each mode passes a time limit matched to its
 * difficulty. Runs while `running` is true, freezes when it turns false,
 * resets whenever `resetKey` changes (play again / new session), and calls
 * `onExpire` once when the limit is reached so the game can end with the
 * result collected so far. `started` stays false for a game restored
 * already-finished, so callers never show a fake timer for it.
 */
export function useCountdownTimer(
  limitMs: number,
  running: boolean,
  resetKey: string | number,
  onExpire: () => void,
) {
  const [remainingMs, setRemainingMs] = useState(limitMs);
  const [started, setStarted] = useState(false);
  const [expired, setExpired] = useState(false);
  const deadlineRef = useRef<number | null>(null);
  const remainingRef = useRef(limitMs);
  const expiredRef = useRef(false);
  const resetKeyRef = useRef(resetKey);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    if (resetKeyRef.current !== resetKey) {
      resetKeyRef.current = resetKey;
      deadlineRef.current = null;
      remainingRef.current = limitMs;
      expiredRef.current = false;
      setRemainingMs(limitMs);
      setStarted(false);
      setExpired(false);
    }
    if (running && !expiredRef.current) {
      if (deadlineRef.current === null) {
        deadlineRef.current = Date.now() + remainingRef.current;
        setStarted(true);
      }
      const tick = () => {
        if (deadlineRef.current === null) return;
        const left = deadlineRef.current - Date.now();
        if (left <= 0) {
          remainingRef.current = 0;
          deadlineRef.current = null;
          expiredRef.current = true;
          setRemainingMs(0);
          setExpired(true);
          onExpireRef.current();
        } else {
          remainingRef.current = left;
          setRemainingMs(left);
        }
      };
      tick();
      const t = setInterval(tick, 200);
      return () => clearInterval(t);
    }
    if (!running && deadlineRef.current !== null) {
      remainingRef.current = Math.max(0, deadlineRef.current - Date.now());
      deadlineRef.current = null;
      setRemainingMs(remainingRef.current);
    }
    return undefined;
  }, [running, resetKey, limitMs]);

  return { remainingMs, started, expired };
}

/** Countdown chip shown in game headers and on result screens. */
export function GameTimer({
  remainingMs,
  label = "Time left",
}: {
  remainingMs: number;
  label?: string;
}) {
  const text = fmtElapsed(remainingMs);
  const urgent = remainingMs <= 10000;
  return (
    <span
      role="timer"
      aria-label={`${label}: ${text}`}
      aria-live="off"
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 font-bold whitespace-nowrap tabular-nums ring-1 ${
        urgent
          ? "bg-[var(--red)]/12 text-[var(--red)] ring-[var(--red)]"
          : "bg-[var(--surface)] text-[var(--text)] ring-[var(--border)]"
      }`}
    >
      <Timer
        size={17}
        className={urgent ? "text-[var(--red)]" : "text-[var(--teal)]"}
        aria-hidden
      />
      <span aria-hidden>
        {label} {text}
      </span>
    </span>
  );
}

export function FlagImg({
  country,
  className = "",
  decorative = false,
}: {
  country: Country;
  className?: string;
  /** Hide the country name from assistive tech when the flag is the question. */
  decorative?: boolean;
}) {
  const src = FLAGS[country.code2];
  if (!src) return null;
  return (
    <img
      src={src}
      alt={decorative ? "" : `Flag of ${country.name}`}
      aria-hidden={decorative || undefined}
      className={`rounded-[4px] object-cover ring-1 ring-black/15 ${className}`}
      loading="lazy"
    />
  );
}

export function OutlineSvg({
  country,
  className = "",
  filled = true,
  decorative = false,
}: {
  country: Country;
  className?: string;
  filled?: boolean;
  decorative?: boolean;
}) {
  const o = OUTLINES[country.code3];
  if (!o) return null;
  return (
    <svg
      viewBox={`-2 -2 ${o.w + 4} ${o.h + 4}`}
      className={className}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `Outline map of ${country.name}`}
    >
      <path
        d={o.d}
        fill={filled ? "var(--teal)" : "none"}
        stroke="var(--navy)"
        strokeWidth={filled ? 0.6 : 1.2}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function AdSlot() {
  return (
    <div
      aria-label="Advertisement"
      className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-[var(--radius)] border-2 border-dashed border-[var(--border)] bg-[var(--surface-alt)] px-4 py-5 text-center"
    >
      <span className="text-xs font-bold tracking-[0.2em] text-[var(--dim)] uppercase">
        Advertisement
      </span>
      <span className="text-xs text-[var(--dim)]">Placeholder only — no ads are running yet</span>
    </div>
  );
}

export function FactGrid({ country }: { country: Country }) {
  const facts: Array<[string, string]> = [
    ["Capital", country.capital],
    ["Region", `${country.subregion} · ${country.region}`],
    [
      "Population",
      `${fmtPopulation(country.population)} (${fmtNumber(country.population)}, ${country.popYear})`,
    ],
    ["Land area", `${fmtNumber(country.area)} km²`],
    ["Language", country.languages.join(", ")],
    [
      "Currency",
      country.currencySymbol
        ? `${country.currency} (${country.currencySymbol})`
        : country.currency,
    ],
    [
      "Neighbours",
      country.neighbors.length ? country.neighbors.join(", ") : "None — no land borders",
    ],
  ];
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {facts.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs font-bold tracking-wide text-[var(--dim)] uppercase">
            {k}
          </dt>
          <dd className="text-[15px] font-semibold text-[var(--text)]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function CountryReveal({ country }: { country: Country }) {
  return (
    <div className="gq-pop overflow-hidden rounded-[var(--radius)] bg-[var(--surface)] ring-1 ring-[var(--border)]">
      <div className="flex items-center gap-4 bg-[var(--navy)] px-5 py-4">
        <FlagImg country={country} className="h-12 w-[72px] shrink-0" />
        <div className="min-w-0">
          <p className="truncate text-2xl font-black text-white dark:text-[#0b2a4a]">
            {country.name}
          </p>
          <p className="truncate text-sm text-white/70 dark:text-[#0b2a4a]/70">
            {country.official}
          </p>
        </div>
        <OutlineSvg
          country={country}
          className="ml-auto hidden h-16 w-16 shrink-0 sm:block"
        />
      </div>
      <div className="px-5 py-4">
        <FactGrid country={country} />
      </div>
    </div>
  );
}

export function ShareButtons({
  text,
  card,
  shareLabel = "Share result",
}: {
  text: string;
  card: ShareCardSpec;
  shareLabel?: string;
}) {
  const [notice, setNotice] = useState("");
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<ShareFormat>("portrait");
  const [caption, setCaption] = useState(text);
  const [preview, setPreview] = useState("");
  const [generating, setGenerating] = useState(false);
  const [working, setWorking] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cardKey = JSON.stringify(card);

  useEffect(() => {
    if (!open) return;
    const accountName = safeStorageGet("gq-account-name");
    setCaption(
      accountName && !text.includes(accountName)
        ? `${text}\n— ${accountName} on GeoQuest Daily`
        : text,
    );
  }, [open, text]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setGenerating(true);
    setPreview("");
    canvasRef.current = null;
    renderShareCard(JSON.parse(cardKey) as ShareCardSpec, format)
      .then((canvas) => {
        if (cancelled) return;
        canvasRef.current = canvas;
        setPreview(canvas.toDataURL("image/png"));
      })
      .catch(() => {
        if (!cancelled) setNotice("The share image could not be created on this device.");
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, format, cardKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function copyCaption(value = caption) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice("Caption copied — paste it anywhere.");
      return true;
    } catch {
      setNotice("Copy failed on this device. Select the caption and copy it manually.");
      return false;
    }
  }

  async function shareImage() {
    const canvas = canvasRef.current;
    if (!canvas || working) return;
    setWorking(true);
    try {
      const blob = await canvasToBlob(canvas);
      const file = new File([blob], shareFileName(card, format), { type: "image/png" });
      const shareData: ShareData = { files: [file], text: caption, title: "GeoQuest Daily" };
      if (navigator.canShare?.(shareData)) {
        await navigator.share(shareData);
        setNotice("Shared!");
      } else if (navigator.share) {
        await navigator.share({ text: caption, title: "GeoQuest Daily" });
        setNotice("Caption shared. Download the PNG to attach the image.");
      } else {
        await copyCaption();
        setNotice("Image sharing is not available here — caption copied; download the PNG instead.");
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setNotice("Sharing cancelled.");
      } else {
        setNotice("Sharing failed on this device — download the PNG or copy the caption.");
      }
    } finally {
      setWorking(false);
    }
  }

  async function downloadImage() {
    const canvas = canvasRef.current;
    if (!canvas || working) return;
    setWorking(true);
    try {
      const blob = await canvasToBlob(canvas);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = shareFileName(card, format);
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${SHARE_FORMATS[format].label} PNG downloaded.`);
    } catch {
      setNotice("The PNG could not be downloaded on this device.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 font-bold text-[var(--on-accent)] transition hover:brightness-110"
        onClick={() => {
          setNotice("");
          setOpen(true);
        }}
      >
        <Share2 size={18} aria-hidden /> {shareLabel}
      </button>
      <button
        type="button"
        aria-label="Copy caption"
        className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2.5 font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition hover:bg-[var(--surface-alt)]"
        onClick={() => {
          const accountName = safeStorageGet("gq-account-name");
          void copyCaption(
            accountName && !text.includes(accountName)
              ? `${text}\n— ${accountName} on GeoQuest Daily`
              : text,
          );
        }}
      >
        <Copy size={18} aria-hidden /> Copy
      </button>
      <button
        type="button"
        aria-label="Preview and download result card image"
        className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] px-4 py-2.5 font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition hover:bg-[var(--surface-alt)]"
        onClick={() => {
          setNotice("");
          setOpen(true);
        }}
      >
        <Download size={18} aria-hidden /> Card PNG
      </button>
      {notice && !open && (
        <span role="status" className="text-sm font-semibold text-[var(--teal)]">
          {notice}
        </span>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#041426]/72 p-0 backdrop-blur-sm sm:items-center sm:p-5"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Share card studio"
            className="max-h-[96dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-4 pt-4 pb-safe shadow-2xl ring-1 ring-[var(--border)] sm:rounded-3xl sm:px-6 sm:py-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-black text-[var(--text)]">Share card</h2>
                <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
                  Preview it, choose a format, then share or download.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close share card studio"
                onClick={() => setOpen(false)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)] ring-1 ring-[var(--border)]"
              >
                <X size={20} aria-hidden />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="Image format">
              {(Object.keys(SHARE_FORMATS) as ShareFormat[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={format === key}
                  onClick={() => setFormat(key)}
                  className={`rounded-2xl px-2 py-2.5 text-center ring-2 transition ${
                    format === key
                      ? "bg-[var(--navy)] text-white ring-[var(--navy)] dark:text-[#0b2a4a]"
                      : "bg-[var(--surface-alt)] text-[var(--text)] ring-[var(--border)]"
                  }`}
                >
                  <span className="block font-black">{SHARE_FORMATS[key].label}</span>
                  <span className="block text-xs font-bold opacity-75">
                    {SHARE_FORMATS[key].detail}
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-4 flex min-h-64 items-center justify-center overflow-hidden rounded-3xl bg-[#07182b] p-3 ring-1 ring-[var(--border)]">
              {preview ? (
                <img
                  src={preview}
                  alt={`Preview of the ${SHARE_FORMATS[format].label.toLowerCase()} GeoQuest share card: ${card.headline}`}
                  className="max-h-[48dvh] w-auto max-w-full rounded-xl object-contain shadow-2xl"
                />
              ) : (
                <p role="status" className="py-16 font-bold text-white/75">
                  {generating ? "Creating your card…" : "Preview unavailable."}
                </p>
              )}
            </div>

            <label htmlFor={`share-caption-${card.title.replace(/[^a-z0-9]+/gi, "-")}`} className="mt-4 block font-black text-[var(--text)]">
              Caption
            </label>
            <textarea
              id={`share-caption-${card.title.replace(/[^a-z0-9]+/gi, "-")}`}
              value={caption}
              maxLength={500}
              rows={4}
              onChange={(event) => setCaption(event.target.value)}
              className="mt-2 w-full resize-y rounded-2xl bg-[var(--surface-alt)] px-4 py-3 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none focus:ring-[var(--accent)]"
            />
            <p className="mt-1 text-right text-xs font-bold text-[var(--dim)]">
              {caption.length}/500
            </p>

            {notice && (
              <p role="status" className="mt-2 font-semibold text-[var(--teal)]">
                {notice}
              </p>
            )}

            <div className="mt-4 grid grid-cols-1 gap-2 pb-2 sm:grid-cols-3">
              <button
                type="button"
                disabled={!preview || generating || working}
                onClick={() => void shareImage()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--accent)] px-5 py-3.5 font-black text-[var(--on-accent)] transition hover:brightness-110 disabled:opacity-45"
              >
                <Share2 size={19} aria-hidden /> Share image
              </button>
              <button
                type="button"
                disabled={!preview || generating || working}
                onClick={() => void downloadImage()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--navy)] px-5 py-3.5 font-black text-white transition hover:brightness-125 disabled:opacity-45 dark:text-[#0b2a4a]"
              >
                <Download size={19} aria-hidden /> Download PNG
              </button>
              <button
                type="button"
                onClick={() => void copyCaption()}
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--surface-alt)] px-5 py-3.5 font-black text-[var(--text)] ring-1 ring-[var(--border)] transition hover:ring-[var(--accent)]"
              >
                <Copy size={19} aria-hidden /> Copy caption
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function SaveNotice({
  error,
  saving,
  onRetry,
}: {
  error: string;
  saving: boolean;
  onRetry: () => void;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="mt-4 flex flex-wrap items-center justify-center gap-3 rounded-[var(--radius)] bg-[var(--red)]/10 px-4 py-3 text-left ring-1 ring-[var(--red)]"
    >
      <p className="min-w-0 flex-1 font-semibold text-[var(--text)]">{error}</p>
      <button
        type="button"
        disabled={saving}
        onClick={onRetry}
        className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 font-black text-[var(--on-accent)] disabled:opacity-50"
      >
        <RotateCcw size={16} aria-hidden /> {saving ? "Saving…" : "Retry save"}
      </button>
    </div>
  );
}

/**
 * Passport stamps earned in a finished game. `earnedCodes` are the countries
 * answered correctly; `ownedBefore` is the stamp set from before the game, so
 * only genuinely new stamps are celebrated.
 */
export function StampNotice({
  earnedCodes,
  ownedBefore,
}: {
  earnedCodes: string[];
  ownedBefore: Set<string>;
}) {
  const fresh = [...new Set(earnedCodes)]
    .filter((code) => !ownedBefore.has(code))
    .map((code) => COUNTRY_BY_CODE3.get(code))
    .filter((c): c is Country => Boolean(c));
  if (fresh.length === 0) return null;
  return (
    <div
      role="status"
      className="gq-pop rounded-[var(--radius)] bg-[var(--teal)]/12 px-4 py-3 ring-1 ring-[var(--teal)]"
    >
      <p className="inline-flex items-center gap-2 font-black text-[var(--text)]">
        <Stamp size={19} className="text-[var(--teal)]" aria-hidden />
        {fresh.length} new passport stamp{fresh.length === 1 ? "" : "s"}!
      </p>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {fresh.map((c) => (
          <li
            key={c.code3}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] py-1 pr-2.5 pl-1 text-sm font-bold text-[var(--text)] ring-1 ring-[var(--border)]"
          >
            <FlagImg country={c} className="h-4 w-6" /> {c.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-xl font-black tracking-tight text-[var(--text)]">{children}</h2>
  );
}
