import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 text-[var(--text)]">
        <section className="w-full max-w-md rounded-[var(--radius)] bg-[var(--surface)] px-6 py-10 text-center ring-1 ring-[var(--border)]">
          <h1 className="text-2xl font-black">Something went off the map</h1>
          <p className="mt-2 font-medium text-[var(--dim)]">
            GeoQuest Daily hit an unexpected error. Your saved progress is not
            changed by reloading.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-[var(--accent)] px-6 py-3 font-black text-[var(--on-accent)]"
          >
            Reload GeoQuest Daily
          </button>
        </section>
      </main>
    );
  }
}

const rootEl = document.querySelector<HTMLElement>("#root");
if (!rootEl) {
  throw new Error("missing #root element");
}

const queryClient = new QueryClient();

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
