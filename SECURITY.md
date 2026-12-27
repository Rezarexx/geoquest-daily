# Security Notes

- **Never commit secrets.** The Supabase service-role key and the database
  password/`DATABASE_URL` must never appear in this repo, in GitHub Pages
  variables, or in any `VITE_*` variable (Vite embeds those in the public
  bundle). `DATABASE_URL` and `ALLOWED_ORIGIN` are Supabase Edge Function
  secrets only.
- The public anon key is browser configuration, not a credential: RLS is
  enabled on every table with no anon/authenticated policies, so it grants no
  direct table access. All data flows through the `geoquest-api` Edge
  Function, which validates requests, sessions, scores and anti-bot checks
  server-side.
- Passwords are stored only as salted PBKDF2 hashes; session tokens only as
  SHA-256 hashes. Neither is ever returned to a client.
- Use a **separate Supabase project** for GeoQuest Daily. Do not share a
  project (or its keys) with another app.
- Report a vulnerability privately through the site owner's contact channel;
  do not open a public issue with exploit details or player data.
