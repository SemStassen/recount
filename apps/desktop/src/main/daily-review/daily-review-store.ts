import {
  ActiveWorkspace,
  DailyReviewError,
  DailyReviewSettings,
} from "@recount/app-ui/host";
import { Context, Effect, Layer, Path, Schema } from "effect";

import { jsonDocument } from "../json-file.ts";

const initialSettings: DailyReviewSettings = {
  backgroundGeneration: true,
  // 17:30, the end of a usual workday.
  reminder: { enabled: false, minutesAfterMidnight: 17 * 60 + 30 },
};

/** What the daily review works from, kept apart from the user's settings. */
const DailyReviewState = Schema.Struct({
  activeWorkspace: Schema.NullOr(ActiveWorkspace),
  /** Start of the day the reminder last fired for, so it fires once a day. */
  lastRemindedDayStart: Schema.NullOr(Schema.Finite),
});

type DailyReviewState = typeof DailyReviewState.Type;

interface Document<A> {
  readonly get: Effect.Effect<A, DailyReviewError>;
  readonly update: (
    update: (current: A) => A
  ) => Effect.Effect<A, DailyReviewError>;
}

const failed = <A, E>(effect: Effect.Effect<A, E>) =>
  effect.pipe(
    Effect.tapError((cause) =>
      Effect.logError("[desktop] daily review storage failed.", cause)
    ),
    Effect.mapError(() => new DailyReviewError())
  );

/**
 * The daily review on this device: the user's settings, and the state background generation
 * and the reminder keep, such as the Workspace the interface last opened.
 */
export class DailyReviewStore extends Context.Service<
  DailyReviewStore,
  {
    readonly settings: Document<DailyReviewSettings>;
    readonly state: Document<DailyReviewState>;
  }
>()("@recount/desktop/DailyReviewStore") {
  static readonly layer = (directory: string) =>
    Layer.effect(
      DailyReviewStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;

        const settings = yield* jsonDocument(
          DailyReviewSettings,
          path.join(directory, "settings.json"),
          initialSettings
        );

        const state = yield* jsonDocument(
          DailyReviewState,
          path.join(directory, "state.json"),
          { activeWorkspace: null, lastRemindedDayStart: null }
        );

        return DailyReviewStore.of({
          settings: {
            get: failed(settings.get),
            update: (update) => failed(settings.update(update)),
          },
          state: {
            get: failed(state.get),
            update: (update) => failed(state.update(update)),
          },
        });
      })
    );
}
