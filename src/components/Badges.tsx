import { useEffect } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  Award,
  Backpack,
  BadgeCheck,
  Binoculars,
  BookOpen,
  Brain,
  CalendarCheck,
  CalendarDays,
  Check,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Eye,
  Flag as FlagIcon,
  Flame,
  Footprints,
  Gem,
  Globe,
  GraduationCap,
  Infinity as InfinityIcon,
  Landmark,
  Languages,
  Layers,
  Library,
  Lightbulb,
  Lock,
  Map as MapIcon,
  MapPin,
  Medal,
  Mountain,
  PartyPopper,
  Pin,
  PinOff,
  Plane,
  Play,
  Rocket,
  Route,
  Scale,
  Search,
  Shapes,
  Shield,
  Sparkles,
  Stamp,
  Star,
  Sun,
  Swords,
  Target,
  Tent,
  Timer,
  Trophy,
  Wand2,
  Waves,
  X,
  Zap,
} from "lucide-react";
import {
  categoryLabel,
  tierLabel,
  type Badge,
  type BadgeTier,
} from "../lib/passport";
import type { Mode } from "../lib/game";
import type { ShareCardSpec } from "../lib/shareCard";
import { ShareButtons } from "./ui";

export interface BadgeUnlockInfo {
  badgeId: string;
  unlockedAt: string | null;
  celebrated: boolean;
}

const BADGE_ICONS: Record<string, typeof Trophy> = {
  "arrow-up-down": ArrowUpDown,
  award: Award,
  backpack: Backpack,
  "badge-check": BadgeCheck,
  binoculars: Binoculars,
  "book-open": BookOpen,
  brain: Brain,
  "calendar-check": CalendarCheck,
  "calendar-days": CalendarDays,
  coins: Coins,
  compass: Compass,
  crosshair: Crosshair,
  crown: Crown,
  eye: Eye,
  flag: FlagIcon,
  flame: Flame,
  footprints: Footprints,
  gem: Gem,
  globe: Globe,
  "graduation-cap": GraduationCap,
  infinity: InfinityIcon,
  landmark: Landmark,
  languages: Languages,
  layers: Layers,
  library: Library,
  lightbulb: Lightbulb,
  map: MapIcon,
  "map-pin": MapPin,
  medal: Medal,
  mountain: Mountain,
  plane: Plane,
  play: Play,
  rocket: Rocket,
  route: Route,
  scale: Scale,
  search: Search,
  shapes: Shapes,
  shield: Shield,
  sparkles: Sparkles,
  stamp: Stamp,
  star: Star,
  sun: Sun,
  swords: Swords,
  target: Target,
  tent: Tent,
  timer: Timer,
  trophy: Trophy,
  wand: Wand2,
  waves: Waves,
  zap: Zap,
};

export function badgeIcon(icon: string): typeof Trophy {
  return BADGE_ICONS[icon] ?? Award;
}

/** Metal colours per tier: [face, deep edge, readable ink on the face]. */
const TIER_STYLE: Record<BadgeTier, { face: string; edge: string; ink: string; chip: string }> = {
  bronze: { face: "#cd7f32", edge: "#8c5420", ink: "#2b1703", chip: "#a5662a" },
  silver: { face: "#c9d4de", edge: "#8496a8", ink: "#1d2c3a", chip: "#64798c" },
  gold: { face: "#f5b921", edge: "#b97e08", ink: "#332100", chip: "#9a6a06" },
  platinum: { face: "#7fd8d8", edge: "#2f8f96", ink: "#06333a", chip: "#1f7a82" },
};

export function TierChip({ tier }: { tier: BadgeTier }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-black tracking-wide text-white uppercase"
      style={{ backgroundColor: TIER_STYLE[tier].chip }}
    >
      <Medal size={12} aria-hidden /> {tierLabel(tier)}
    </span>
  );
}

export function BadgeMedallion({
  badge,
  size = 52,
}: {
  badge: Badge;
  size?: number;
}) {
  const Icon = badgeIcon(badge.icon);
  const style = TIER_STYLE[badge.tier];
  return (
    <span
      aria-hidden
      className="relative flex shrink-0 items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: badge.unlocked ? style.face : "var(--surface-alt)",
        boxShadow: `inset 0 0 0 3px ${badge.unlocked ? style.edge : "var(--border)"}, inset 0 0 0 6px ${badge.unlocked ? style.face : "var(--surface-alt)"}`,
        color: badge.unlocked ? style.ink : "var(--dim)",
      }}
    >
      <Icon size={Math.round(size * 0.46)} aria-hidden />
      {!badge.unlocked && (
        <span className="absolute -right-0.5 -bottom-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--dim)] ring-1 ring-[var(--border)]">
          <Lock size={10} aria-hidden />
        </span>
      )}
    </span>
  );
}

export function fmtBadgeNumber(n: number): string {
  return n.toLocaleString("en-US");
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function fmtUnlockDate(iso: string): string {
  const [y = "", m = "1", d = "1"] = iso.slice(0, 10).split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? ""} ${y}`;
}

export function badgeShareSpec(
  badge: Badge,
  collection: { unlocked: number; total: number },
  unlock?: BadgeUnlockInfo,
): ShareCardSpec {
  return {
    title: "Badge unlocked",
    headline: badge.name,
    subheadline: `${tierLabel(badge.tier)} badge · ${badge.description}`,
    // The share card renders at most three stat chips.
    stats: [
      { label: "Tier", value: tierLabel(badge.tier) },
      ...(unlock?.unlockedAt
        ? [{ label: "Unlocked", value: fmtUnlockDate(unlock.unlockedAt) }]
        : [{ label: "Category", value: categoryLabel(badge.category) }]),
      { label: "Badges", value: `${collection.unlocked}/${collection.total}` },
    ],
    lines: [`${categoryLabel(badge.category)} badge`],
    visual: { kind: "world" },
    cta: "Can you earn this badge?",
  };
}

export function badgeShareText(
  badge: Badge,
  collection: { unlocked: number; total: number },
): string {
  return `I unlocked the ${tierLabel(badge.tier)} badge “${badge.name}” on GeoQuest Daily (${badge.description}). That's ${collection.unlocked}/${collection.total} badges — can you earn it too?`;
}

export function BadgeProgressBar({ badge, tall = false }: { badge: Badge; tall?: boolean }) {
  const pct = Math.min(100, Math.round((badge.progress / badge.target) * 100));
  return (
    <span
      className={`block overflow-hidden rounded-full bg-[var(--border)] ${tall ? "h-3" : "h-1.5"}`}
      role="progressbar"
      aria-valuenow={badge.progress}
      aria-valuemin={0}
      aria-valuemax={badge.target}
      aria-label={`${badge.name} progress: ${fmtBadgeNumber(badge.progress)} of ${fmtBadgeNumber(badge.target)}`}
    >
      <span
        className="block h-full rounded-full transition-[width] duration-500"
        style={{
          width: `${pct}%`,
          backgroundColor: badge.unlocked
            ? TIER_STYLE[badge.tier].face
            : "var(--teal)",
        }}
      />
    </span>
  );
}

export function BadgeCard({
  badge,
  pinned,
  onOpen,
  onTogglePin,
}: {
  badge: Badge;
  pinned: boolean;
  onOpen: (badge: Badge) => void;
  onTogglePin: (badge: Badge) => void;
}) {
  return (
    <div
      className={`relative rounded-[var(--radius)] ring-1 transition ${
        badge.unlocked
          ? "bg-[var(--surface)] ring-[var(--border)]"
          : "bg-[var(--surface)] ring-[var(--border)]"
      } hover:ring-2 hover:ring-[var(--accent)]`}
      style={
        badge.unlocked
          ? { boxShadow: `inset 0 3px 0 0 ${TIER_STYLE[badge.tier].face}` }
          : undefined
      }
    >
      <button
        type="button"
        onClick={() => onOpen(badge)}
        aria-label={`${badge.name}, ${tierLabel(badge.tier)} badge, ${badge.unlocked ? "unlocked" : "locked"}, progress ${fmtBadgeNumber(badge.progress)} of ${fmtBadgeNumber(badge.target)}. View details`}
        className="block w-full px-4 py-4 pr-12 text-left"
      >
        <span className="flex items-start gap-3">
          <BadgeMedallion badge={badge} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="font-black text-[var(--text)]">{badge.name}</span>
              {badge.unlocked && (
                <Check size={16} className="shrink-0 text-[var(--green)]" aria-hidden />
              )}
            </span>
            <span className="mt-1 block">
              <TierChip tier={badge.tier} />
            </span>
            <span className="mt-1.5 block text-sm font-medium text-[var(--dim)]">
              {badge.description}
            </span>
          </span>
        </span>
        <span className="mt-3 flex items-center gap-2">
          <span className="flex-1">
            <BadgeProgressBar badge={badge} />
          </span>
          <span className="text-xs font-black text-[var(--dim)] tabular-nums">
            {fmtBadgeNumber(badge.progress)}/{fmtBadgeNumber(badge.target)}
          </span>
        </span>
        {badge.progressNote && (
          <span className="mt-1 block text-xs font-semibold text-[var(--dim)]">
            {badge.progressNote}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={() => onTogglePin(badge)}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${badge.name}` : `Pin ${badge.name} as a favourite`}
        className={`absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full ring-1 transition ${
          pinned
            ? "bg-[var(--accent)] text-[var(--on-accent)] ring-[var(--accent)]"
            : "bg-[var(--surface-alt)] text-[var(--dim)] ring-[var(--border)] hover:text-[var(--text)]"
        }`}
      >
        {pinned ? <PinOff size={17} aria-hidden /> : <Pin size={17} aria-hidden />}
      </button>
    </div>
  );
}

const MODE_LABEL: Record<Mode, string> = {
  daily: "Mystery Country",
  flag: "Flag Quiz",
  capital: "Capital Quiz",
  outline: "Outline Quiz",
  higherlower: "Higher or Lower",
  timeattack: "Time Attack",
  challenge: "Challenge a Friend",
  mappin: "World Map Pin",
  borderchain: "Border Chain",
  currency: "Currency Quiz",
  language: "Language Quiz",
  trio: "Daily Trio",
};

export function BadgeDetail({
  badge,
  unlock,
  pinned,
  pinNotice,
  collection,
  onClose,
  onTogglePin,
  onPlay,
}: {
  badge: Badge;
  unlock?: BadgeUnlockInfo;
  pinned: boolean;
  pinNotice: string;
  collection: { unlocked: number; total: number };
  onClose: () => void;
  onTogglePin: (badge: Badge) => void;
  onPlay: (mode: Mode) => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const remaining = badge.target - badge.progress;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#041426]/72 backdrop-blur-sm sm:items-center sm:p-5"
      role="presentation"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`${badge.name} badge details`}
        className="max-h-[94dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] px-5 pt-5 pb-safe shadow-2xl ring-1 ring-[var(--border)] sm:rounded-3xl sm:pb-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-4">
            <BadgeMedallion badge={badge} size={84} />
            <div className="min-w-0">
              <h2 className="text-2xl leading-tight font-black text-[var(--text)]">
                {badge.name}
              </h2>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <TierChip tier={badge.tier} />
                <span className="inline-flex rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-[11px] font-black tracking-wide text-[var(--dim)] uppercase ring-1 ring-[var(--border)]">
                  {categoryLabel(badge.category)}
                </span>
                {pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[11px] font-black tracking-wide text-[var(--text)] uppercase">
                    <Pin size={11} aria-hidden /> Pinned
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close badge details"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)] ring-1 ring-[var(--border)]"
          >
            <X size={20} aria-hidden />
          </button>
        </div>

        <p className="mt-4 text-lg font-semibold text-[var(--text)]">
          {badge.description}
        </p>
        {badge.progressNote && (
          <p className="mt-1 font-medium text-[var(--dim)]">{badge.progressNote}</p>
        )}

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-black text-[var(--text)]">
              {fmtBadgeNumber(badge.progress)}
              <span className="text-[var(--dim)]"> / {fmtBadgeNumber(badge.target)}</span>
            </span>
            <span className="text-sm font-bold text-[var(--dim)]">
              {badge.unlocked
                ? "Unlocked"
                : `${fmtBadgeNumber(remaining)} to go`}
            </span>
          </div>
          <div className="mt-2">
            <BadgeProgressBar badge={badge} tall />
          </div>
        </div>

        <p
          role="status"
          className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-bold ring-1 ${
            badge.unlocked
              ? "bg-[var(--green)]/12 text-[var(--text)] ring-[var(--green)]"
              : "bg-[var(--surface-alt)] text-[var(--dim)] ring-[var(--border)]"
          }`}
        >
          {badge.unlocked ? (
            <>
              <Check size={17} className="text-[var(--green)]" aria-hidden />
              {unlock?.unlockedAt
                ? `Unlocked ${fmtUnlockDate(unlock.unlockedAt)}`
                : "Unlocked — earned before unlock dates were tracked"}
            </>
          ) : (
            <>
              <Lock size={16} aria-hidden /> Locked — keep playing to earn it
            </>
          )}
        </p>

        {pinNotice && (
          <p role="alert" className="mt-3 font-semibold text-[var(--red)]">
            {pinNotice}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2 pb-2">
          <button
            type="button"
            onClick={() => onTogglePin(badge)}
            aria-pressed={pinned}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 font-black ring-1 transition ${
              pinned
                ? "bg-[var(--surface-alt)] text-[var(--text)] ring-[var(--border)]"
                : "bg-[var(--navy)] text-white ring-[var(--navy)] hover:brightness-125 dark:text-[#0b2a4a]"
            }`}
          >
            {pinned ? <PinOff size={18} aria-hidden /> : <Pin size={18} aria-hidden />}
            {pinned ? "Unpin badge" : "Pin as favourite"}
          </button>
          {badge.mode && (
            <button
              type="button"
              onClick={() => onPlay(badge.mode as Mode)}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-5 py-2.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <Play size={18} aria-hidden />
              {badge.unlocked ? `Play ${MODE_LABEL[badge.mode]}` : `Earn it in ${MODE_LABEL[badge.mode]}`}
            </button>
          )}
        </div>

        {badge.unlocked && (
          <div className="mt-2 border-t border-[var(--border)] pt-4 pb-2">
            <ShareButtons
              shareLabel="Share badge"
              text={badgeShareText(badge, collection)}
              card={badgeShareSpec(badge, collection, unlock)}
            />
          </div>
        )}
      </section>
    </div>
  );
}

export function PinnedBadges({
  badges,
  onOpen,
}: {
  badges: Badge[];
  onOpen: (badge: Badge) => void;
}) {
  if (badges.length === 0) return null;
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {badges.map((badge) => (
        <button
          key={badge.id}
          type="button"
          onClick={() => onOpen(badge)}
          aria-label={`Pinned badge ${badge.name}, ${tierLabel(badge.tier)}, ${badge.unlocked ? "unlocked" : `progress ${fmtBadgeNumber(badge.progress)} of ${fmtBadgeNumber(badge.target)}`}. View details`}
          className="flex flex-col items-center gap-1.5 rounded-[var(--radius)] bg-[var(--surface)] px-2 py-3.5 text-center ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
          style={
            badge.unlocked
              ? { boxShadow: `inset 0 3px 0 0 ${TIER_STYLE[badge.tier].face}` }
              : undefined
          }
        >
          <BadgeMedallion badge={badge} size={56} />
          <span className="line-clamp-2 min-h-10 text-sm leading-tight font-black text-[var(--text)]">
            {badge.name}
          </span>
          <span className="text-xs font-bold text-[var(--dim)]">
            {badge.unlocked
              ? `${tierLabel(badge.tier)} · Unlocked`
              : `${fmtBadgeNumber(badge.progress)}/${fmtBadgeNumber(badge.target)} to earn`}
          </span>
        </button>
      ))}
    </div>
  );
}

export function NextBadgeCard({
  badge,
  onOpen,
}: {
  badge: Badge;
  onOpen: (badge: Badge) => void;
}) {
  const remaining = badge.target - badge.progress;
  return (
    <button
      type="button"
      onClick={() => onOpen(badge)}
      aria-label={`Closest next badge: ${badge.name}. ${badge.description}. Progress ${fmtBadgeNumber(badge.progress)} of ${fmtBadgeNumber(badge.target)}. View details`}
      className="flex w-full items-center gap-4 rounded-[var(--radius)] bg-[var(--navy)] px-5 py-4 text-left text-white transition hover:brightness-125 dark:text-[#0b2a4a]"
    >
      <BadgeMedallion badge={badge} size={60} />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-black tracking-wide uppercase opacity-75">
          Closest next badge
        </span>
        <span className="mt-0.5 block text-lg leading-tight font-black">
          {badge.name} · {tierLabel(badge.tier)}
        </span>
        <span className="mt-0.5 block text-sm font-medium opacity-80">
          {badge.description} — {fmtBadgeNumber(remaining)} to go
        </span>
        <span className="mt-2 block max-w-sm">
          <BadgeProgressBar badge={badge} />
        </span>
      </span>
      <ArrowRight size={24} aria-hidden className="shrink-0" />
    </button>
  );
}

export function BadgeToast({
  badges,
  onView,
  onClose,
}: {
  badges: Badge[];
  onView: () => void;
  onClose: () => void;
}) {
  if (badges.length === 0) return null;
  const shown = badges.slice(0, 3);
  const extra = badges.length - shown.length;
  return (
    <div
      role="status"
      aria-live="polite"
      className="gq-pop fixed inset-x-3 bottom-24 z-40 mx-auto max-w-md rounded-3xl bg-[#0b2a4a] px-4 py-4 text-white shadow-2xl ring-2 ring-[var(--accent)] md:bottom-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]">
          <PartyPopper size={23} aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg leading-tight font-black">
            {badges.length === 1 ? "Badge unlocked!" : `${badges.length} badges unlocked!`}
          </p>
          <ul className="mt-2 space-y-1.5">
            {shown.map((badge) => (
              <li key={badge.id} className="flex items-center gap-2.5">
                <BadgeMedallion badge={badge} size={34} />
                <span className="min-w-0">
                  <span className="block truncate font-black">{badge.name}</span>
                  <span className="block text-xs font-bold text-white/70">
                    {tierLabel(badge.tier)} · {categoryLabel(badge.category)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {extra > 0 && (
            <p className="mt-1.5 text-sm font-bold text-white/75">
              …and {extra} more in your Passport
            </p>
          )}
          <button
            type="button"
            onClick={onView}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 font-black text-[var(--on-accent)] transition hover:brightness-110"
          >
            View badges <ArrowRight size={16} aria-hidden />
          </button>
        </div>
        <button
          type="button"
          aria-label="Dismiss badge celebration"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white"
        >
          <X size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}
