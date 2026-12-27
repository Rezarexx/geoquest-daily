import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  CalendarCheck,
  Check,
  Globe,
  Pin,
  Play,
  Search,
  Stamp,
} from "lucide-react";
import { COUNTRIES, COUNTRY_BY_CODE3, type Country } from "../data/countries";
import { countryMatchesQuery, normalizeName } from "../lib/game";
import {
  BADGE_CATEGORIES,
  BADGE_TIERS,
  REGIONS,
  categoryLabel,
  nextBadge,
  regionStampCounts,
  stampedRegions,
  tierCounts,
  tierLabel,
  type Badge,
  type BadgeCategory,
  type BadgeStats,
  type BadgeTier,
} from "../lib/passport";
import { AdSlot, CountryReveal, FlagImg, SectionTitle, ShareButtons } from "./ui";
import { BadgeCard, NextBadgeCard, PinnedBadges, TierChip } from "./Badges";

type StatusFilter = "all" | "collected" | "missing";
type BadgeStatusFilter = "all" | "unlocked" | "locked";

function FilterChip({
  label,
  active,
  onClick,
  teal = false,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  teal?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${
        active
          ? teal
            ? "bg-[var(--teal)] text-[#042f2f]"
            : "bg-[var(--accent)] text-[var(--on-accent)]"
          : "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)] hover:ring-[var(--accent)]"
      }`}
    >
      {label}
    </button>
  );
}

export function Passport({
  stats,
  badges,
  pinnedIds,
  pinNotice,
  recentStamps,
  goPlay,
  onOpenBadge,
  onTogglePin,
}: {
  stats: BadgeStats;
  badges: Badge[];
  pinnedIds: string[];
  pinNotice: string;
  recentStamps: Array<{ code3: string; createdAt: string }>;
  goPlay: () => void;
  onOpenBadge: (badge: Badge) => void;
  onTogglePin: (badge: Badge) => void;
}) {
  const [region, setRegion] = useState<string>("All");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [badgeCategory, setBadgeCategory] = useState<BadgeCategory | "all">("all");
  const [badgeStatus, setBadgeStatus] = useState<BadgeStatusFilter>("all");
  const [badgeTier, setBadgeTier] = useState<BadgeTier | "all">("all");
  const [badgeQuery, setBadgeQuery] = useState("");
  const [selected, setSelected] = useState<Country | null>(null);
  const selectedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected) selectedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected]);

  const unlocked = badges.filter((b) => b.unlocked).length;
  const next = useMemo(() => nextBadge(badges), [badges]);
  const pinnedBadges = pinnedIds
    .map((id) => badges.find((b) => b.id === id))
    .filter((b): b is Badge => Boolean(b));
  const visibleBadges = useMemo(() => {
    const q = normalizeName(badgeQuery);
    return badges.filter(
      (badge) =>
        (badgeCategory === "all" || badge.category === badgeCategory) &&
        (badgeStatus === "all" ||
          (badgeStatus === "unlocked" ? badge.unlocked : !badge.unlocked)) &&
        (badgeTier === "all" || badge.tier === badgeTier) &&
        (!q ||
          normalizeName(
            `${badge.name} ${badge.description} ${categoryLabel(badge.category)} ${tierLabel(badge.tier)}`,
          ).includes(q)),
    );
  }, [badges, badgeCategory, badgeStatus, badgeTier, badgeQuery]);
  const stampCount = stats.stampCodes.size;
  const total = COUNTRIES.length;
  const pct = Math.round((stampCount / total) * 100);
  const regionCounts = useMemo(
    () => regionStampCounts(stats.stampCodes),
    [stats.stampCodes],
  );

  const list = useMemo(() => {
    return COUNTRIES.filter((c) => {
      const has = stats.stampCodes.has(c.code3);
      return (
        (region === "All" || c.region === region) &&
        (status === "all" || (status === "collected" ? has : !has)) &&
        countryMatchesQuery(c, query)
      );
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [query, region, status, stats.stampCodes]);

  const latest = recentStamps
    .map((s) => ({
      country: COUNTRIES.find((c) => c.code3 === s.code3),
      createdAt: s.createdAt,
    }))
    .filter((s): s is { country: Country; createdAt: string } => Boolean(s.country))
    .slice(0, 8);

  return (
    <div className="mx-auto w-full max-w-4xl">
      {/* Passport cover */}
      <section className="relative overflow-hidden rounded-3xl bg-[#0b2a4a] px-5 py-7 text-white sm:px-8">
        <Stamp
          size={190}
          aria-hidden
          className="pointer-events-none absolute -right-8 -bottom-10 rotate-12 text-white/8"
        />
        <div className="relative">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-bold">
            <Stamp size={15} aria-hidden /> GeoQuest Passport
          </p>
          <h1 className="mt-3 text-4xl font-black tracking-tight">
            {stampCount}
            <span className="text-white/60"> / {total} stamps</span>
          </h1>
          <p className="mt-1.5 max-w-lg font-medium text-white/80">
            Answer a country correctly in any game to stamp it into your passport.
            Collect all {total} and earn every badge.
          </p>
          <div
            className="mt-5 h-3.5 max-w-lg overflow-hidden rounded-full bg-white/15"
            role="progressbar"
            aria-valuenow={stampCount}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-label={`${stampCount} of ${total} passport stamps collected`}
          >
            <div
              className="h-full rounded-full bg-[#ff8a3d] transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold">
              <Award size={16} aria-hidden /> {unlocked}/{badges.length} badges
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-bold">
              <Globe size={16} aria-hidden /> {pct}% of the world
            </span>
            <button
              type="button"
              onClick={goPlay}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-1.5 font-black text-[var(--on-accent)] transition hover:brightness-110"
            >
              <Play size={16} aria-hidden /> Earn stamps
            </button>
          </div>
          <div className="mt-4">
            <ShareButtons
              shareLabel="Share passport"
              text={`My GeoQuest Passport: ${stampCount}/193 country stamps and ${unlocked}/${badges.length} badges. How much of the world can you collect?`}
              card={{
                title: "GeoQuest Passport",
                headline: `${stampCount}/193 stamps`,
                subheadline: `${pct}% of the world collected`,
                stats: [
                  { label: "Stamps", value: `${stampCount}/193` },
                  { label: "Badges", value: `${unlocked}/${badges.length}` },
                  { label: "Regions", value: `${stampedRegions(stats.stampCodes).size}/5` },
                ],
                visual: (() => {
                  const latestCountry = recentStamps
                    .map((stamp) => COUNTRY_BY_CODE3.get(stamp.code3))
                    .find(Boolean);
                  return latestCountry
                    ? { kind: "flag" as const, country: latestCountry, label: latestCountry.name }
                    : { kind: "world" as const };
                })(),
                cta: "Collect the world with me",
              }}
            />
          </div>
        </div>
      </section>

      {/* Region progress */}
      <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {regionCounts.map(({ region: r, stamped, total: regionTotal }) => (
          <button
            key={r}
            type="button"
            aria-pressed={region === r}
            onClick={() => setRegion(region === r ? "All" : r)}
            className={`rounded-[var(--radius)] px-3.5 py-3 text-left ring-1 transition ${
              region === r
                ? "bg-[var(--teal)]/15 ring-2 ring-[var(--teal)]"
                : "bg-[var(--surface)] ring-[var(--border)] hover:ring-[var(--accent)]"
            }`}
          >
            <span className="flex items-center justify-between gap-1 font-black text-[var(--text)]">
              {r}
              {stamped === regionTotal && (
                <Check size={16} className="text-[var(--green)]" aria-label="Region complete" />
              )}
            </span>
            <span className="mt-0.5 block text-sm font-bold text-[var(--dim)]">
              {stamped}/{regionTotal} stamps
            </span>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
              <span
                className="block h-full rounded-full bg-[var(--teal)]"
                style={{ width: `${regionTotal ? (stamped / regionTotal) * 100 : 0}%` }}
              />
            </span>
          </button>
        ))}
      </div>

      {/* Badges */}
      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <SectionTitle>Badges</SectionTitle>
        <span className="text-sm font-bold text-[var(--dim)]">
          {unlocked} of {badges.length} unlocked
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2" aria-label="Badges by tier">
        {tierCounts(badges).map(({ tier, label, unlocked: tierUnlocked, total: tierTotal }) => (
          <span
            key={tier}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-3 py-1.5 text-sm font-black text-[var(--text)] ring-1 ring-[var(--border)]"
          >
            <TierChip tier={tier} /> {tierUnlocked}/{tierTotal}
            <span className="sr-only">{label} badges unlocked</span>
          </span>
        ))}
      </div>

      {next && (
        <div className="mt-4">
          <NextBadgeCard badge={next} onOpen={onOpenBadge} />
        </div>
      )}

      {pinnedBadges.length > 0 && (
        <div className="mt-5">
          <h3 className="flex items-center gap-1.5 font-black text-[var(--text)]">
            <Pin size={17} className="text-[var(--accent)]" aria-hidden /> Pinned favourites
            <span className="text-sm font-bold text-[var(--dim)]">
              ({pinnedBadges.length}/3 — shown on Home &amp; Records)
            </span>
          </h3>
          <div className="mt-2.5">
            <PinnedBadges badges={pinnedBadges} onOpen={onOpenBadge} />
          </div>
        </div>
      )}

      {pinNotice && (
        <p role="alert" className="mt-3 font-semibold text-[var(--red)]">
          {pinNotice}
        </p>
      )}

      <div className="relative mt-5">
        <label htmlFor="badge-search" className="sr-only">
          Search badges
        </label>
        <Search
          size={20}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--dim)]"
        />
        <input
          id="badge-search"
          value={badgeQuery}
          onChange={(e) => setBadgeQuery(e.target.value)}
          placeholder="Search badges…"
          autoComplete="off"
          className="w-full rounded-full bg-[var(--surface)] py-3 pr-4 pl-12 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Badge category filter">
        <FilterChip
          label="All categories"
          active={badgeCategory === "all"}
          onClick={() => setBadgeCategory("all")}
        />
        {BADGE_CATEGORIES.map(({ id, label }) => (
          <FilterChip
            key={id}
            label={label}
            active={badgeCategory === id}
            onClick={() => setBadgeCategory(id)}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Badge status and tier filters">
        {(
          [
            ["all", "All badges"],
            ["unlocked", "Unlocked"],
            ["locked", "Locked"],
          ] as Array<[BadgeStatusFilter, string]>
        ).map(([value, label]) => (
          <FilterChip
            key={value}
            label={label}
            active={badgeStatus === value}
            onClick={() => setBadgeStatus(value)}
            teal
          />
        ))}
        <span className="mx-1 hidden h-8 w-px bg-[var(--border)] sm:block" aria-hidden />
        <FilterChip
          label="All tiers"
          active={badgeTier === "all"}
          onClick={() => setBadgeTier("all")}
          teal
        />
        {BADGE_TIERS.map(({ id, label }) => (
          <FilterChip
            key={id}
            label={label}
            active={badgeTier === id}
            onClick={() => setBadgeTier(id)}
            teal
          />
        ))}
      </div>

      <p className="mt-3 text-sm font-bold text-[var(--dim)]" role="status">
        Showing {visibleBadges.length} of {badges.length} badges — tap a badge for
        details, pin up to 3 favourites.
      </p>

      {visibleBadges.length === 0 ? (
        <p className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-8 text-center font-semibold text-[var(--dim)] ring-1 ring-[var(--border)]">
          No badge matches those filters.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleBadges.map((badge) => (
            <li key={badge.id}>
              <BadgeCard
                badge={badge}
                pinned={pinnedIds.includes(badge.id)}
                onOpen={onOpenBadge}
                onTogglePin={onTogglePin}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-4 ring-1 ring-[var(--border)]">
        <p className="font-black text-[var(--text)]">Share your badge collection</p>
        <p className="mt-0.5 text-sm font-medium text-[var(--dim)]">
          {unlocked}/{badges.length} badges unlocked
          {pinnedBadges.length > 0
            ? ` · Pinned: ${pinnedBadges.map((b) => b.name).join(", ")}`
            : " · Pin up to 3 favourites to feature them"}
        </p>
        <div className="mt-3">
          <ShareButtons
            shareLabel="Share badges"
            text={`My GeoQuest badge collection: ${unlocked}/${badges.length} badges unlocked (${tierCounts(badges)
              .map((t) => `${t.label} ${t.unlocked}/${t.total}`)
              .join(", ")}). How many can you earn?`}
            card={{
              title: "Badge collection",
              headline: `${unlocked}/${badges.length} badges`,
              subheadline:
                pinnedBadges.length > 0
                  ? `Pinned: ${pinnedBadges.map((b) => b.name).join(" · ")}`
                  : "Bronze to Platinum — collect them all",
              // The share card renders at most three stat chips, so the
              // four tier counts travel as detail lines instead.
              lines: [
                tierCounts(badges)
                  .slice(0, 2)
                  .map((t) => `${t.label} ${t.unlocked}/${t.total}`)
                  .join("  ·  "),
                tierCounts(badges)
                  .slice(2)
                  .map((t) => `${t.label} ${t.unlocked}/${t.total}`)
                  .join("  ·  "),
              ],
              visual: { kind: "world" },
              cta: "Start your badge hunt",
            }}
          />
        </div>
      </div>

      {/* Latest stamps */}
      {latest.length > 0 && (
        <div className="mt-8">
          <SectionTitle>Latest stamps</SectionTitle>
          <ul className="mt-3 flex flex-wrap gap-2">
            {latest.map(({ country, createdAt }) => (
              <li
                key={country.code3}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--surface)] py-1.5 pr-3 pl-1.5 ring-1 ring-[var(--border)]"
              >
                <FlagImg country={country} decorative className="h-5 w-[30px]" />
                <span className="font-bold text-[var(--text)]">{country.name}</span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--dim)]">
                  <CalendarCheck size={13} aria-hidden />
                  {createdAt.slice(0, 10)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Stamp collection */}
      <div className="mt-8 flex items-end justify-between gap-3">
        <SectionTitle>Stamp collection</SectionTitle>
        <span className="text-sm font-bold text-[var(--dim)]" role="status">
          {list.length} countr{list.length === 1 ? "y" : "ies"}
        </span>
      </div>

      <div className="relative mt-4">
        <label htmlFor="passport-search" className="sr-only">
          Search countries in your passport
        </label>
        <Search
          size={20}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--dim)]"
        />
        <input
          id="passport-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a country…"
          autoComplete="off"
          className="w-full rounded-full bg-[var(--surface)] py-3 pr-4 pl-12 font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
        />
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {["All", ...REGIONS].map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={region === r}
            onClick={() => setRegion(r)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${
              region === r
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)] hover:ring-[var(--accent)]"
            }`}
          >
            {r}
          </button>
        ))}
        <span className="mx-1 hidden h-8 w-px bg-[var(--border)] sm:block" aria-hidden />
        {(
          [
            ["all", "All"],
            ["collected", "Collected"],
            ["missing", "Missing"],
          ] as Array<[StatusFilter, string]>
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={status === value}
            onClick={() => setStatus(value)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${
              status === value
                ? "bg-[var(--teal)] text-[#042f2f]"
                : "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)] hover:ring-[var(--teal)]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {selected && (
        <div ref={selectedRef} className="mt-4 scroll-mt-24">
          <CountryReveal country={selected} />
          <p
            role="status"
            className={`mt-2 inline-flex items-center gap-1.5 font-bold ${
              stats.stampCodes.has(selected.code3)
                ? "text-[var(--green)]"
                : "text-[var(--dim)]"
            }`}
          >
            <Stamp size={17} aria-hidden />
            {stats.stampCodes.has(selected.code3)
              ? `${selected.name} is stamped in your passport.`
              : `Not stamped yet — answer ${selected.name} correctly in any game to collect it.`}
          </p>
        </div>
      )}

      {list.length === 0 ? (
        <p className="mt-5 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-8 text-center font-semibold text-[var(--dim)] ring-1 ring-[var(--border)]">
          {status === "collected" && stampCount === 0
            ? "No stamps yet — finish a game and answer countries correctly to start collecting."
            : "No country matches those filters."}
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {list.map((c) => {
            const has = stats.stampCodes.has(c.code3);
            return (
              <li key={c.code3}>
                <button
                  type="button"
                  onClick={() => setSelected(c)}
                  aria-label={`${c.name} — ${has ? "stamped" : "not stamped yet"}`}
                  className={`relative flex w-full items-center gap-2.5 rounded-[var(--radius)] px-3 py-2.5 text-left ring-1 transition hover:ring-2 hover:ring-[var(--accent)] ${
                    has
                      ? "bg-[var(--surface)] ring-[var(--border)]"
                      : "bg-[var(--surface-alt)] ring-transparent"
                  } ${selected?.code3 === c.code3 ? "ring-2 ring-[var(--accent)]" : ""}`}
                >
                  <FlagImg
                    country={c}
                    className={`h-8 w-12 shrink-0 ${has ? "" : "opacity-35 grayscale"}`}
                  />
                  <span className="min-w-0">
                    <span
                      className={`block truncate text-sm font-black ${
                        has ? "text-[var(--text)]" : "text-[var(--dim)]"
                      }`}
                    >
                      {c.name}
                    </span>
                    <span className="block truncate text-xs font-semibold text-[var(--dim)]">
                      {c.region}
                    </span>
                  </span>
                  {has && (
                    <Stamp
                      size={17}
                      aria-hidden
                      className="absolute top-1.5 right-1.5 rotate-12 text-[var(--accent)]"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-8">
        <AdSlot />
      </div>
    </div>
  );
}
