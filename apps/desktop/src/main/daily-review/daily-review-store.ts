import { ActiveWorkspace, DailyReviewSettings } from "@recount/app-ui/host";
import type { WorkSuggestionDayRange } from "@recount/app-ui/host";
import { Context, Effect, Layer, Path, Schema } from "effect";

import { makeJsonDocument } from "../json-document.ts";

const DailyReviewState = Schema.Struct({
  settings: DailyReviewSettings,
  activeWorkspace: Schema.NullOr(ActiveWorkspace),
  /** The start of the day that the reminder last fired for. Thus it fires one time each day. */
  lastRemindedDayStart: Schema.NullOr(Schema.Finite),
});

type DailyReviewState = typeof DailyReviewState.Type;

const initialState: DailyReviewState = {
  settings: {
    backgroundGeneration: true,
    // The end of a usual workday.
    reminder: { enabled: false, minutesAfterMidnight: 17 * 60 + 30 },
  },
  activeWorkspace: null,
  lastRemindedDayStart: null,
};

interface DailyReviewStoreShape {
  readonly get: Effect.Effect<DailyReviewState>;
  readonly update: (
    update: (current: DailyReviewState) => DailyReviewState
  ) => Effect.Effect<DailyReviewState>;
  /** Holds a day for the interface to open. It replaces a day that still waits. */
  readonly requestDayToOpen: (
    dayRange: WorkSuggestionDayRange
  ) => Effect.Effect<void>;
  readonly takeDayToOpen: Effect.Effect<WorkSuggestionDayRange | null>;
}

/**
 * The daily review on this device, in one file: the user's settings, and the data that background
 * generation and the reminder use. It also holds the day that a notification asked the interface to
 * open.
 */
export class DailyReviewStore extends Context.Service<
  DailyReviewStore,
  DailyReviewStoreShape
>()("@recount/desktop/DailyReviewStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      DailyReviewStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;
        let dayToOpen: WorkSuggestionDayRange | null = null;

        const document = yield* makeJsonDocument(
          DailyReviewState,
          path.join(directory, "daily-review.json"),
          initialState
        );

        return DailyReviewStore.of({
          get: document.get,
          update: document.update,
          requestDayToOpen: (dayRange) =>
            Effect.sync(() => {
              dayToOpen = dayRange;
            }),
          takeDayToOpen: Effect.sync(() => {
            const day = dayToOpen;
            dayToOpen = null;

            return day;
          }),
        });
      })
    );
}
