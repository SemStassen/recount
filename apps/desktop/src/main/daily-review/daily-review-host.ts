import { DailyReviewError } from "@recount/app-ui/host";
import type { DailyReview, WorkSuggestionDayKey } from "@recount/app-ui/host";
import { Clock, Context, Effect, Layer } from "effect";

import { WorkSuggestionStore } from "../work-suggestions/work-suggestion-store.ts";
import { DailyReviewPreferenceStore } from "./daily-review-preferences.ts";
import { reviewSessions } from "./review-sessions.ts";

/** The interface's view of the daily review; signals stay with the window that receives them. */
export class DailyReviewHost extends Context.Service<
  DailyReviewHost,
  Omit<DailyReview, "onDayRequested"> & {
    /** Holds a day for the interface to open, replacing any day still waiting. */
    readonly requestDay: (key: WorkSuggestionDayKey) => Effect.Effect<void>;
  }
>()("@recount/desktop/DailyReviewHost") {
  static readonly layer = Layer.effect(
    DailyReviewHost,
    Effect.gen(function* () {
      const preferences = yield* DailyReviewPreferenceStore;
      const store = yield* WorkSuggestionStore;
      let requestedDay: WorkSuggestionDayKey | null = null;

      return DailyReviewHost.of({
        getSettings: preferences.get.pipe(
          Effect.map(({ settings }) => settings)
        ),
        setSettings: (settings) =>
          preferences
            .update((current) => ({ ...current, settings }))
            .pipe(Effect.asVoid),
        setActiveWorkspace: (activeWorkspace) =>
          preferences
            .update((current) => ({ ...current, activeWorkspace }))
            .pipe(Effect.asVoid),
        listSessions: Clock.currentTimeMillis.pipe(
          Effect.flatMap(store.listReviewLogs),
          Effect.map(reviewSessions),
          Effect.mapError(() => new DailyReviewError())
        ),
        takeRequestedDay: Effect.sync(() => {
          const day = requestedDay;
          requestedDay = null;

          return day;
        }),
        requestDay: (key) =>
          Effect.sync(() => {
            requestedDay = key;
          }),
      });
    })
  );
}
