// GeoQuest Daily API — Supabase Edge Function.
//
// GitHub Pages serves only the static frontend. This function is the entire
// backend: guest progress, username+password accounts (minimum 8 characters,
// salted PBKDF2 hashes), sessions (hashed tokens), leaderboard, duels,
// passport stamps, badges, anti-bot checks, reports and contact messages.
//
// Security model:
// - The browser sends the public anon key only to pass the Supabase gateway
//   (verify_jwt stays ON). It grants no table access: RLS is enabled on every
//   table with no anon/authenticated policies.
// - This function connects to Postgres with DATABASE_URL, a server-only
//   secret set with `supabase secrets set`. It must never be committed or put
//   in a VITE_* variable.
// - Every action validates its request and response with Zod, locked modes
//   require a real login session, and scores/dates/stamps are checked
//   server-side. There is no local/fake login fallback.
import postgres from "npm:postgres@3.4.7";
import { drizzle } from "npm:drizzle-orm@0.45.2/postgres-js";
import { Actions } from "../_shared/actions.ts";
import * as schema from "../_shared/schema.ts";

const databaseUrl =
  Deno.env.get("DATABASE_URL") ?? Deno.env.get("SUPABASE_DB_URL");
if (!databaseUrl) {
  throw new Error("DATABASE_URL/SUPABASE_DB_URL is not set for geoquest-api");
}

// Transaction-mode pooler friendly: no prepared statements, one connection
// per isolate.
const sql = postgres(databaseUrl, { prepare: false, max: 1 });
const db = drizzle(sql, { schema });

const allowedOrigins = (Deno.env.get("ALLOWED_ORIGIN") ?? "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

function corsHeaders(request: Request): HeadersInit {
  const origin = request.headers.get("Origin") ?? "";
  const allowOrigin = allowedOrigins.includes("*")
    ? "*"
    : allowedOrigins.includes(origin)
      ? origin
      : (allowedOrigins[0] ?? "*");
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

function json(request: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), "Content-Type": "application/json" },
  });
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (request.method !== "POST") {
    return json(request, 405, { ok: false, error: "Method not allowed." });
  }

  let payload: { action?: unknown; args?: unknown };
  try {
    payload = await request.json();
  } catch {
    return json(request, 400, { ok: false, error: "Request body must be JSON." });
  }

  const actionName = typeof payload.action === "string" ? payload.action : "";
  const action = (Actions as Record<string, any>)[actionName];
  if (!action) {
    return json(request, 404, { ok: false, error: "Unknown action." });
  }

  try {
    const args = action.request.parse(payload.args ?? {});
    const ctx = {
      db: () => db,
      invalidateQueries: () => undefined,
    };
    const result = await action.handler(ctx, args);
    const data = action.response.parse(result);
    return json(request, 200, { ok: true, data });
  } catch (error) {
    const issues = (error as { issues?: Array<{ message?: string }> })?.issues;
    if (Array.isArray(issues) && issues.length > 0) {
      return json(request, 400, {
        ok: false,
        error: issues[0]?.message ?? "That request was not valid.",
      });
    }
    if (error instanceof Error) {
      // Action handlers throw player-readable errors (locked mode, expired
      // session, invalid score...). Unexpected failures are logged below.
      const known =
        /registered players|session expired|not valid|outside the playable|does not match|more passport stamps|unknown country|already belongs|pinned favourite|badge does not exist/i.test(
          error.message,
        );
      if (known) return json(request, 400, { ok: false, error: error.message });
      console.error("geoquest-api error", error);
      return json(request, 500, {
        ok: false,
        error: "Something went wrong on the server. Please try again.",
      });
    }
    console.error("geoquest-api unknown error", error);
    return json(request, 500, {
      ok: false,
      error: "Something went wrong on the server. Please try again.",
    });
  }
});
