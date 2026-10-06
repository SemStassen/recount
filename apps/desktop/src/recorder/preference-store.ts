import { generateUUID } from "@recount/kernel";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";

const recorderPreferencesFilename = "recorder-preferences.json";

interface RecorderPreferences {
  readonly captureEnabled: boolean;
}

const RecorderPreferencesSchema = Schema.Struct({
  captureEnabled: Schema.Boolean,
});

class RecorderPreferenceStoreError extends Schema.TaggedError<RecorderPreferenceStoreError>()(
  "desktop/RecorderPreferenceStoreError",
  { cause: Schema.Unknown }
) {}

/** Persists capture intent for the local OS user on this device. */
export class RecorderPreferenceStore extends Context.Service<
  RecorderPreferenceStore,
  {
    readonly load: Effect.Effect<
      RecorderPreferences | null,
      RecorderPreferenceStoreError
    >;
    readonly save: (
      preferences: RecorderPreferences
    ) => Effect.Effect<void, RecorderPreferenceStoreError>;
  }
>()("@recount/desktop/RecorderPreferenceStore") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      RecorderPreferenceStore,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const statePath = path.join(dataDirectory, recorderPreferencesFilename);

        return RecorderPreferenceStore.of({
          load: Effect.gen(function* () {
            if (!(yield* fs.exists(statePath))) {
              return null;
            }

            const contents = yield* fs.readFileString(statePath);

            return yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(RecorderPreferencesSchema)
            )(contents);
          }).pipe(
            Effect.mapError(
              (cause) => new RecorderPreferenceStoreError({ cause })
            )
          ),
          save: ({ captureEnabled }) =>
            Effect.gen(function* () {
              yield* fs.makeDirectory(dataDirectory, {
                recursive: true,
                mode: 0o700,
              });

              const temporaryPath = path.join(
                dataDirectory,
                `.recorder-preferences-${generateUUID()}.json`
              );

              yield* fs.writeFileString(
                temporaryPath,
                JSON.stringify({ captureEnabled }),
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
                (cause) => new RecorderPreferenceStoreError({ cause })
              )
            ),
        });
      })
    );
}
