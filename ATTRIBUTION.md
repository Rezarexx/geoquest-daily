# Data Sources & Attribution

GeoQuest Daily is built on open data. The same attribution is shown to players
on the in-game **Data Sources** page and in the site footer.

- **Country facts** (names, capitals, regions, land area, languages,
  currencies, borders, coordinates): the open
  [mledoze/countries](https://raw.githubusercontent.com/mledoze/countries/master/countries.json)
  dataset. The game includes 193 independent countries; Vatican City is
  excluded because it has no World Bank population figure.
- **Population**: [World Bank](https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&per_page=20000&date=2023:2024)
  indicator `SP.POP.TOTL`, latest available year per country, labelled with its
  year in the UI.
- **Flags**: [FlagCDN](https://flagcdn.com) PNGs, downloaded at build time and
  stored in `src/assets/flags/` so the published site serves its own copies.
- **Country outlines**: Natural Earth data via the open
  [world.geo.json](https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json)
  dataset. 166 of the 193 countries have outlines; the rest are excluded from
  the Outline Quiz only.

Country data is a snapshot, not a live feed. Capitals, currencies, languages
and borders can change, and some facts are disputed. Corrections are welcome
through the in-game Contact page.

## Code licence

No open-source licence has been chosen yet. Until the owner adds a `LICENSE`
file, the code is **all rights reserved** — publishing the repository makes it
readable, not reusable. The datasets above keep their own terms; check each
source before reusing its data.
