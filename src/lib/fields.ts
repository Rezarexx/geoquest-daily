/**
 * Standalone replacement for the Space SDK field macro.
 *
 * The server (Supabase Edge Function) is the source of truth for every input
 * limit and validates all requests with Zod. These props are intentionally
 * empty: forms use noValidate plus explicit in-page messages, so browser
 * defaults never hide the game's own guidance.
 */
function makeFieldProxy(): any {
  return new Proxy(
    {},
    {
      get: () => makeFieldProxy(),
    },
  );
}

export function actionFields<T = unknown>(): any {
  void (null as T | null);
  return makeFieldProxy();
}
