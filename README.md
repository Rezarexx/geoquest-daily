# GeoQuest Daily

A free daily geography game for a global audience: one mystery country, six
clues, every day at 00:00 UTC — plus flag, capital, outline, currency and
language quizzes, Higher or Lower, World Map Pin, Border Chain, Time Attack,
Daily Trio, Challenge a Friend duels, 193 passport stamps, 71 badges, streaks
and a public leaderboard.

**Target site:** https://rezarexx.github.io/geoquest-daily/
(repository `Rezarexx/geoquest-daily`, GitHub Pages)

## Architecture (honest split)

GitHub Pages is **static hosting only** — it cannot run accounts, a database
or anti-bot checks. GeoQuest Daily is therefore split in two:

| Part | Where it runs | What it does |
| --- | --- | --- |
| Frontend (`src/`, Vite + React) | GitHub Pages | All pages and games, About / How to Play / FAQ / Privacy / Terms / Contact / Data Sources, SEO + social-preview metadata |
| Backend (`supabase/`) | Supabase (separate project) | Postgres data + `geoquest-api` Edge Function: guest progress, username+password accounts, sessions, leaderboard, duels, stamps, badges, anti-bot, name reports, contact messages, account export/delete |

Supabase Auth itself is not used for player accounts because it requires an
email address or phone number, while GeoQuest registration is deliberately
username-only. Instead the Edge Function implements the same credential rules
against Postgres: salted PBKDF2 password hashes, hashed session tokens,
rate limits and anti-bot checks, all server-side.

There is **no fake local login**. If the backend is not configured, the site
still loads and explains that accounts/saved progress are disabled until the
owner finishes the Supabase setup below.

### Game/account rules preserved

- Guests play Mystery Country, Flag Quiz, Capital Quiz and Higher or Lower.
  The other modes, full Passport & Badges and leaderboard listing need an
  account; the server rejects guest results for locked modes.
- Registration is just a unique username + password (**minimum 8 characters**),
  display name optional, no email/phone. Passwords are salted PBKDF2 hashes;
  session tokens are stored only as SHA-256 hashes.
- Anti-bot: honeypot, single-use form tokens with minimum fill time, rate
  limits, progressive login delay, maths human-check after repeated failures,
  server-side score/date/stamp validation.
- Account settings: change display name, change password (signs out other
  sessions), sign out everywhere, download/copy your data as JSON, delete
  your account permanently (duel opponents keep an anonymised record).
- Boxes labelled **Advertisement** are empty placeholders. No ad network,
  domain purchase or tracking is included.

## 1. Create a separate Supabase project

> Use a **new, separate Supabase project for GeoQuest Daily**. Do not reuse
> another app's project (for example Nusantara Quest) and do not copy its
> keys. No credentials of any kind are included in this repo.

1. In the Supabase dashboard, create a project (for example `geoquest-daily`)
   and save its database password in your password manager.
2. Open **SQL Editor** and run
   `supabase/migrations/202612270001_geoquest_daily.sql` once
   (or link the CLI and run `supabase db push`). This creates all tables,
   indexes and enables Row Level Security with **no anon policies** — browsers
   cannot touch tables directly.
3. Install the Supabase CLI, then link and deploy the Edge Function:

   ```bash
   supabase login
   supabase link --project-ref YOUR-GEOQUEST-PROJECT-REF
   supabase secrets set DATABASE_URL="postgresql://postgres.YOUR-GEOQUEST-PROJECT-REF:YOUR_DB_PASSWORD@aws-0-YOUR-REGION.pooler.supabase.com:6543/postgres"
   supabase secrets set ALLOWED_ORIGIN="https://rezarexx.github.io"
   supabase functions deploy geoquest-api
   ```

   - `DATABASE_URL`: use the **transaction pooler** connection string from
     Project Settings → Database (port 6543). It is a server-only secret.
   - `ALLOWED_ORIGIN`: your Pages origin (add a custom-domain origin later if
     you buy one; comma-separate multiple origins).
   - Keep `verify_jwt = true` (already set in `supabase/config.toml`). The
     browser's public anon key passes the gateway; player sessions are
     separate hashed tokens validated inside the function.
   - The **service-role key is not used** and must never be exposed.
4. From Project Settings → API, note the **Project URL** and **anon public
   key** for the frontend variables below.

## 2. Configure the frontend

Copy `.env.example` to `.env.local` for local development and fill in your own
project values:

```bash
VITE_SUPABASE_URL=https://YOUR-GEOQUEST-PROJECT-REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

These are public browser configuration. Never put `DATABASE_URL`, a database
password or a service-role key in any `VITE_*` variable.

## 3. Run locally

```bash
npm install
npm run dev      # local frontend (needs .env.local for accounts/progress)
npm test         # package/secret/RLS checks
npm run build    # typecheck + production build into dist/
npm run preview  # preview the production build
```

## 4. Publish on GitHub Pages

1. Push this folder to `Rezarexx/geoquest-daily` (branch `main`).
2. In the repo: **Settings → Secrets and variables → Actions → Variables**,
   add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from your GeoQuest
   Supabase project.
3. In **Settings → Pages**, set **Source: GitHub Actions**.
4. Push to `main` (or run the workflow manually). The
   `.github/workflows/deploy-pages.yml` workflow tests, builds and deploys
   `dist/` to Pages.
5. Open https://rezarexx.github.io/geoquest-daily/ and verify: guest modes,
   registration (password ≥ 8), a locked mode unlocking after login,
   leaderboard entry, account settings, Privacy/Terms/Contact pages.

If you later add a custom domain, update the canonical/Open Graph URLs in
`index.html`, `ALLOWED_ORIGIN` in Supabase secrets, and the Pages custom
domain setting. No domain is required to launch.

## Project layout

```text
src/                         React frontend (Pages)
  components/PublicPages.tsx About, How to Play, FAQ, Privacy, Terms,
                             Contact, Data Sources, 404
  data/flags.ts             FlagCDN flag image URLs (see ATTRIBUTION.md)
public/                      favicon, manifest, robots, og-image.svg
supabase/
  migrations/                Postgres schema + RLS lockdown
  functions/geoquest-api/    Edge Function entry (CORS, dispatch, errors)
  functions/_shared/         action logic + Drizzle schema (server-only)
.github/workflows/           GitHub Pages build/deploy
scripts/check-package.mjs    required-file, secret-shape and RLS checks
```

## Data, licence and ads

Country data sources and attribution are in `ATTRIBUTION.md` and on the
in-game Data Sources page. No code licence has been chosen yet (all rights
reserved until the owner adds one). Advertisement boxes are labelled
placeholders only — add a real ad network later only with its own account,
domain approval and a Privacy Policy update.
