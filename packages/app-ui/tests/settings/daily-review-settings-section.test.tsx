// @vitest-environment happy-dom
import { Deferred, Effect } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vite-plus/test";

import { DailyReviewSettingsSection } from "../../src/features/settings/recorded-activity/daily-review-settings-section.tsx";
import type {
  DailyReview,
  DailyReviewSettings,
} from "../../src/host/daily-review.ts";
import type { Toasts } from "../../src/runtime/action-services.ts";

// oxlint-disable-next-line vitest/prefer-import-in-mock -- The runner needs the router, toasts and the confirm dialog; the section only needs its save run.
vi.mock("#hooks/use-run-effect.ts", async () => {
  const effect = await import("effect");
  const services = await import("#runtime/action-services.ts");

  return {
    useRunEffect:
      () =>
      async <A,>(run: Effect.Effect<A, never, Toasts>) =>
        await effect.Effect.runPromiseExit(
          run.pipe(
            effect.Effect.provideService(services.Toasts, {
              add: () => effect.Effect.void,
            })
          )
        ),
  };
});

vi.mock(import("../../src/hooks/use-time-format.ts"), async () => {
  const { makeTimeFormat } = await import("../../src/lib/date-time-format.ts");

  return { useTimeFormat: () => makeTimeFormat("24h") };
});

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

describe(DailyReviewSettingsSection, () => {
  it("keeps a second change from overwriting a save in flight", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const gate = Deferred.makeUnsafe<boolean>();
    const saves: Array<DailyReviewSettings> = [];

    let stored: DailyReviewSettings = {
      backgroundGeneration: false,
      reminder: { enabled: false, minutesAfterMidnight: 1020 },
    };

    const operations: DailyReview = {
      getSettings: Effect.sync(() => stored),
      setSettings: Effect.fnUntraced(function* (settings) {
        saves.push(settings);
        yield* Deferred.await(gate);
        stored = settings;
      }),
      setActiveWorkspace: () => Effect.void,
      takeRequestedReviewDay: Effect.succeed(null),
      onReviewDayRequested: () => () => {},
    };

    await act(async () => {
      root.render(<DailyReviewSettingsSection operations={operations} />);
      await Promise.resolve();
    });

    const toggle = (label: string) => {
      container.querySelector<HTMLElement>(`[aria-label="${label}"]`)?.click();
    };

    await act(async () => {
      toggle("Background suggestions");
      await Promise.resolve();
    });
    await act(async () => {
      toggle("Review reminder");
      await Promise.resolve();
    });

    expect(saves).toHaveLength(1);
    expect(
      container.querySelector<HTMLElement>('[aria-label="Review reminder"]')
        ?.dataset.disabled
    ).toBeDefined();

    await act(async () => {
      await Effect.runPromise(Deferred.succeed(gate, true));
    });
    await act(async () => {
      toggle("Review reminder");
      await Promise.resolve();
    });

    expect(saves).toStrictEqual([
      {
        backgroundGeneration: true,
        reminder: { enabled: false, minutesAfterMidnight: 1020 },
      },
      {
        backgroundGeneration: true,
        reminder: { enabled: true, minutesAfterMidnight: 1020 },
      },
    ]);

    act(() => {
      root.unmount();
    });
    container.remove();
  });
});
