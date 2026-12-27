import { z } from "npm:zod@4.4.3";

export { z };

/** Minimal action context for the Supabase Edge Function runtime. */
export interface Ctx {
  // Returns the Drizzle Postgres database handle. The generic mirrors the
  // original Space SDK call shape: ctx.db<typeof schema>().
  db<T = unknown>(): any;
  invalidateQueries(): void;
}

export type ActionsModule = Record<string, any>;

/**
 * Defines one API action. The dispatcher in ../geoquest-api/index.ts parses
 * the request with `request`, calls `handler`, and validates the result with
 * `response`, so the browser can never smuggle unvalidated shapes through.
 */
export function defineAction<R extends z.ZodType, S extends z.ZodType>(def: {
  description: string;
  request: R;
  response: S;
  handler: (ctx: Ctx, args: z.infer<R>) => Promise<z.infer<S>> | z.infer<S>;
}) {
  return def;
}
