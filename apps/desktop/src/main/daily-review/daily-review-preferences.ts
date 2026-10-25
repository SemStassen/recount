import {
  ActiveWorkspace,
  DailyReviewError,
  DailyReviewSettings,
} from "@recount/app-ui/host";
import type { FileSystem, Path } from "effect";
import { Context, Effect, Layer, Schema, Semaphore } from "effect";

import { jsonFile } from "../json-file.ts";

const DailyReviewPreferencesSchema = Schema.Struct({
  settings: DailyReviewSettings,
  /** Start of the local day the reminder last fired for, so it fires once a day. */
  lastRemindedDayStart: Schema.NullOr(Schema.Finite),
  activeWorkspace: Schema.NullOr(ActiveWorkspace),
});

export type DailyReviewPreferences = typeof DailyReviewPreferencesSchema.Type;

const preferencesFile = jsonFile(DailyReviewPreferencesSchema);

const initialPreferences: DailyReviewPreferences = {
  settings: {
    backgroundGeneration: true,
    // 17:30, the end of a usual workday.
    reminder: { enabled: false, minutesAfterMidnight: 17 * 60 + 30 },
  },
  lastRemindedDayStart: null,
  activeWorkspace: null,
};

/** Device-local review settings, kept apart from the recorder's capture preferences. */
export class DailyReviewPreferenceStore extends Context.Service<
  DailyReviewPreferenceStore,
  {
    readonly get: Effect.Effect<DailyReviewPreferences, DailyReviewError>;
    readonly update: (
      update: (preferences: DailyReviewPreferences) => DailyReviewPreferences
    ) => Effect.Effect<DailyReviewPreferences, DailyReviewError>;
  }
>()("@recount/desktop/DailyReviewPreferenceStore") {
  static readonly layer = (filePath: string) =>
    Layer.effect(
      DailyReviewPreferenceStore,
      Effect.gen(function* () {
        const services = yield* Effect.context<
          FileSystem.FileSystem | Path.Path
        >();

        const writes = yield* Semaphore.make(1);

        const get = preferencesFile
          .read(filePath)
          .pipe(Effect.map((preferences) => preferences ?? initialPreferences));

        const failed = <A, E>(
          effect: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>
        ) =>
          effect.pipe(
            Effect.provideContext(services),
            Effect.tapError((cause) =>
              Effect.logError("[desktop] review preferences failed.", cause)
            ),
            Effect.mapError(() => new DailyReviewError())
          );

        return DailyReviewPreferenceStore.of({
          get: failed(get),
          update: (update) =>
            failed(
              writes.withPermit(
                Effect.gen(function* () {
                  const preferences = update(yield* get);

                  yield* preferencesFile.write(filePath, preferences);

                  return preferences;
                })
              )
            ),
        });
      })
    );
}
