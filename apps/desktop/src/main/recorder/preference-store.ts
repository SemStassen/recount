import { Context, Effect, Layer, Path, Schema } from "effect";

import { makeJsonDocument } from "../json-document.ts";

const RecorderPreferences = Schema.Struct({
  isCaptureEnabled: Schema.Boolean,
});

type RecorderPreferences = typeof RecorderPreferences.Type;

interface RecorderPreferenceStoreShape {
  readonly load: Effect.Effect<RecorderPreferences>;
  readonly save: (preferences: RecorderPreferences) => Effect.Effect<void>;
}

/** Persists capture intent for the local OS user on this device. */
export class RecorderPreferenceStore extends Context.Service<
  RecorderPreferenceStore,
  RecorderPreferenceStoreShape
>()("@recount/desktop/RecorderPreferenceStore") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      RecorderPreferenceStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;

        const document = yield* makeJsonDocument(
          RecorderPreferences,
          path.join(dataDirectory, "recorder-preferences.json"),
          { isCaptureEnabled: false }
        );

        return RecorderPreferenceStore.of({
          load: document.get,
          save: (preferences) =>
            document.update(() => preferences).pipe(Effect.asVoid),
        });
      })
    );
}
