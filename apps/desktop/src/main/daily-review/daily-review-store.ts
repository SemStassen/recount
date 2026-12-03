import { ActiveWorkspace, DailyReviewSettings } from "@recount/app-ui/host";
import type { WorkSuggestionDayRange } from "@recount/app-ui/host";
import { Context, Effect, Layer, Path, Schema } from "effect";
import type { DateTime } from "effect";

import { makeJsonDocument } from "../json-document.ts";

const DailyReviewState = Schema.Struct({
  settings: DailyReviewSettings,
  activeWorkspace: Schema.NullOr(ActiveWorkspace),
  lastRemindedDayStart: Schema.NullOr(Schema.DateTimeUtc),
});

type DailyReviewState = typeof DailyReviewState.Type;

const initialState: DailyReviewState = {
  settings: {
    backgroundGeneration: true,
    reminder: { enabled: false, minutesAfterMidnight: 17 * 60 + 30 },
  },
  activeWorkspace: null,
  lastRemindedDayStart: null,
};

interface DailyReviewStoreShape {
  readonly get: Effect.Effect<DailyReviewState>;
  readonly getSettings: Effect.Effect<DailyReviewSettings>;
  readonly setSettings: (settings: DailyReviewSettings) => Effect.Effect<void>;
  readonly setActiveWorkspace: (
    activeWorkspace: ActiveWorkspace
  ) => Effect.Effect<void>;
  readonly markReminded: (dayStart: DateTime.Utc) => Effect.Effect<void>;
  readonly requestReviewDay: (
    dayRange: WorkSuggestionDayRange
  ) => Effect.Effect<void>;
  readonly takeRequestedReviewDay: Effect.Effect<WorkSuggestionDayRange | null>;
}

export class DailyReviewStore extends Context.Service<
  DailyReviewStore,
  DailyReviewStoreShape
>()("@recount/desktop/DailyReviewStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      DailyReviewStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;
        let requestedReviewDay: WorkSuggestionDayRange | null = null;

        const document = yield* makeJsonDocument({
          schema: DailyReviewState,
          filePath: path.join(directory, "daily-review.json"),
          initial: initialState,
        });

        return DailyReviewStore.of({
          get: document.get,
          getSettings: document.get.pipe(
            Effect.map(({ settings }) => settings)
          ),
          setSettings: (settings) =>
            document.update((current) => ({ ...current, settings })),
          setActiveWorkspace: (activeWorkspace) =>
            document.update((current) => ({ ...current, activeWorkspace })),
          markReminded: (dayStart) =>
            document.update((current) => ({
              ...current,
              lastRemindedDayStart: dayStart,
            })),
          requestReviewDay: (dayRange) =>
            Effect.sync(() => {
              requestedReviewDay = dayRange;
            }),
          takeRequestedReviewDay: Effect.sync(() => {
            const day = requestedReviewDay;
            requestedReviewDay = null;

            return day;
          }),
        });
      })
    );
}
