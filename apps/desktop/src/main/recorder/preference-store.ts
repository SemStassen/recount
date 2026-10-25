import { Context, Effect, Layer, Path, Schema } from "effect";
import type { FileSystem } from "effect";

import { jsonFile } from "../json-file.ts";
import { RecorderPreferenceStoreError } from "./errors.ts";

const recorderPreferencesFilename = "recorder-preferences.json";

const RecorderPreferencesSchema = Schema.Struct({
  captureEnabled: Schema.Boolean,
});

type RecorderPreferences = typeof RecorderPreferencesSchema.Type;

const preferencesFile = jsonFile(RecorderPreferencesSchema);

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
        const path = yield* Path.Path;

        const services = yield* Effect.context<
          FileSystem.FileSystem | Path.Path
        >();

        const statePath = path.join(dataDirectory, recorderPreferencesFilename);

        const failed = <A, E>(
          effect: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>
        ) =>
          effect.pipe(
            Effect.provideContext(services),
            Effect.mapError(
              (cause) => new RecorderPreferenceStoreError({ cause })
            )
          );

        return RecorderPreferenceStore.of({
          load: failed(preferencesFile.read(statePath)),
          save: (preferences) =>
            failed(preferencesFile.write(statePath, preferences)),
        });
      })
    );
}
