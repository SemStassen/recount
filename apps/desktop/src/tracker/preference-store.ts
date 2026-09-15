import { CapturePreference } from "@recount/interface/platform";
import { generateUUID } from "@recount/kernel";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";

export interface TrackerPreferences {
  readonly capturePreference: typeof CapturePreference.Type;
}

const TrackerPreferencesSchema = Schema.Struct({
  capturePreference: CapturePreference,
});

export class TrackerPreferenceStoreError extends Schema.TaggedError<TrackerPreferenceStoreError>()(
  "desktop/TrackerPreferenceStoreError",
  { cause: Schema.Unknown }
) {}

/** Restores user preference only; credentials and verified authority have separate lifetimes. */
export class TrackerPreferenceStore extends Context.Service<
  TrackerPreferenceStore,
  {
    readonly load: Effect.Effect<
      TrackerPreferences | null,
      TrackerPreferenceStoreError
    >;
    readonly save: (
      preferences: TrackerPreferences
    ) => Effect.Effect<void, TrackerPreferenceStoreError>;
  }
>()("@recount/desktop/TrackerPreferenceStore") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      TrackerPreferenceStore,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        // Keep the legacy path so existing installations restore their preference.
        const statePath = path.join(dataDirectory, "tracker-state.json");

        return TrackerPreferenceStore.of({
          load: Effect.gen(function* () {
            if (!(yield* fs.exists(statePath))) {
              return null;
            }

            const contents = yield* fs.readFileString(statePath);

            // The schema strips the legacy authorization snapshot: disk cannot grant authority.
            return yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(TrackerPreferencesSchema)
            )(contents);
          }).pipe(
            Effect.mapError(
              (cause) => new TrackerPreferenceStoreError({ cause })
            )
          ),
          save: ({ capturePreference }) =>
            Effect.gen(function* () {
              yield* fs.makeDirectory(dataDirectory, {
                recursive: true,
                mode: 0o700,
              });

              const temporaryPath = path.join(
                dataDirectory,
                `.tracker-state-${generateUUID()}.json`
              );

              yield* fs.writeFileString(
                temporaryPath,
                JSON.stringify({ capturePreference }),
                { mode: 0o600 }
              );

              yield* fs
                .rename(temporaryPath, statePath)
                .pipe(
                  Effect.ensuring(
                    fs.remove(temporaryPath, { force: true }).pipe(Effect.orDie)
                  )
                );
            }).pipe(
              Effect.mapError(
                (cause) => new TrackerPreferenceStoreError({ cause })
              )
            ),
        });
      })
    );
}
