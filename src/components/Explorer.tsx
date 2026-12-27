import { useMemo, useState } from "react";
import { ArrowLeft, Search, Stamp } from "lucide-react";
import { COUNTRIES, COUNTRY_BY_NAME, type Country } from "../data/countries";
import { countryMatchesQuery, fmtPopulation } from "../lib/game";
import { AdSlot, FactGrid, FlagImg, OutlineSvg } from "./ui";

const REGIONS = ["All", "Africa", "Americas", "Asia", "Europe", "Oceania"];
type Sort = "name" | "population" | "area";

export function Explorer({ stamps }: { stamps: Set<string> }) {
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("All");
  const [sort, setSort] = useState<Sort>("name");
  const [selected, setSelected] = useState<Country | null>(null);

  const list = useMemo(() => {
    const filtered = COUNTRIES.filter(
      (c) =>
        (region === "All" || c.region === region) && countryMatchesQuery(c, query),
    );
    return [...filtered].sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : sort === "population"
          ? b.population - a.population
          : b.area - a.area,
    );
  }, [query, region, sort]);

  if (selected) {
    return (
      <div className="mx-auto w-full max-w-3xl">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="inline-flex items-center gap-2 font-bold text-[var(--teal)]"
        >
          <ArrowLeft size={18} aria-hidden /> All countries
        </button>
        <div className="gq-rise mt-3 overflow-hidden rounded-[var(--radius)] bg-[var(--surface)] ring-1 ring-[var(--border)]">
          <div className="flex flex-wrap items-center gap-4 bg-[var(--navy)] px-5 py-5">
            <FlagImg country={selected} decorative className="h-16 w-24 shrink-0 shadow-lg" />
            <div className="min-w-0">
              <h1 className="text-3xl font-black text-white dark:text-[#0b2a4a]">
                {selected.name}
              </h1>
              <p className="text-white/70 dark:text-[#0b2a4a]/70">{selected.official}</p>
            </div>
            <OutlineSvg
              country={selected}
              className="ml-auto h-24 w-24 shrink-0"
            />
          </div>
          <div className="px-5 py-5">
            <p
              role="status"
              className={`mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ${
                stamps.has(selected.code3)
                  ? "bg-[var(--green)]/12 text-[var(--green)] ring-[var(--green)]"
                  : "bg-[var(--surface-alt)] text-[var(--dim)] ring-[var(--border)]"
              }`}
            >
              <Stamp size={15} aria-hidden />
              {stamps.has(selected.code3)
                ? "Stamped in your passport"
                : "Not stamped yet — answer it correctly in a game to collect it"}
            </p>
            <FactGrid country={selected} />
            {selected.neighbors.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-bold tracking-wide text-[var(--dim)] uppercase">
                  Explore a neighbour
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {selected.neighbors.map((name) => {
                    const n = COUNTRY_BY_NAME.get(name);
                    if (!n) return null;
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() => { setSelected(n); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                        className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 font-bold text-[var(--text)] ring-1 ring-[var(--border)] transition hover:ring-[var(--accent)]"
                      >
                        <FlagImg country={n} decorative className="h-4 w-6" /> {name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl">
      <h1 className="text-3xl font-black tracking-tight text-[var(--text)]">
        Explore 193 Countries
      </h1>
      <p className="mt-1 text-[var(--dim)]">
        Capitals, flags, populations and neighbours — brush up before your next game.
      </p>

      <div className="relative mt-5">
        <label htmlFor="country-search" className="sr-only">
          Search countries or capitals
        </label>
        <Search
          size={20}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[var(--dim)]"
        />
        <input
          id="country-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search a country or capital…"
          autoComplete="off"
          className="w-full rounded-full bg-[var(--surface)] py-3.5 pr-4 pl-12 text-base font-semibold text-[var(--text)] ring-2 ring-[var(--border)] outline-none placeholder:text-[var(--dim)] focus:ring-[var(--accent)]"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {REGIONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={region === r}
            onClick={() => setRegion(r)}
            className={`rounded-full px-4 py-2 font-bold transition ${
              region === r
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface)] text-[var(--text)] ring-1 ring-[var(--border)] hover:ring-[var(--accent)]"
            }`}
          >
            {r}
          </button>
        ))}
        <label className="ml-auto inline-flex items-center gap-2 font-bold text-[var(--dim)]">
          Sort
          <select
            aria-label="Sort countries"
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="rounded-full bg-[var(--surface)] px-3 py-2 font-bold text-[var(--text)] ring-1 ring-[var(--border)]"
          >
            <option value="name">Name A–Z</option>
            <option value="population">Population</option>
            <option value="area">Land area</option>
          </select>
        </label>
      </div>

      <p className="mt-4 text-sm font-bold text-[var(--dim)]" role="status">
        {list.length} countr{list.length === 1 ? "y" : "ies"}
      </p>

      {list.length === 0 ? (
        <p className="mt-6 rounded-[var(--radius)] bg-[var(--surface)] px-5 py-8 text-center font-semibold text-[var(--dim)] ring-1 ring-[var(--border)]">
          No country matches “{query}”. Try another spelling.
        </p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c) => (
            <li key={c.code3}>
              <button
                type="button"
                onClick={() => { setSelected(c); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                className="relative flex w-full items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] px-4 py-3 text-left ring-1 ring-[var(--border)] transition hover:ring-2 hover:ring-[var(--accent)]"
              >
                <FlagImg country={c} decorative className="h-10 w-[60px] shrink-0 shadow-sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-black text-[var(--text)]">
                    {c.name}
                  </span>
                  <span className="block truncate text-sm font-semibold text-[var(--dim)]">
                    {c.capital} · {fmtPopulation(c.population)} people
                  </span>
                </span>
                {stamps.has(c.code3) && (
                  <Stamp
                    size={18}
                    aria-label="Stamped in your passport"
                    className="shrink-0 rotate-12 text-[var(--accent)]"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-8">
        <AdSlot />
      </div>
    </div>
  );
}
