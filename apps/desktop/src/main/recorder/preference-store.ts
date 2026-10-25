import { Context, Effect, Layer, Path, Schema } from "effect";

import { jsonDocument } from "../json-file.ts";

const RecorderPreferences = Schema.Struct({
  captureEnabled: Schema.Boolean,
});

type RecorderPreferences = typeof RecorderPreferences.Type;

/** Persists capture intent for the local OS user on this device. */
export class RecorderPreferenceStore extends Context.Service<
  RecorderPreferenceStore,
  {
    readonly load: Effect.Effect<RecorderPreferences>;
    readonly save: (preferences: RecorderPreferences) => Effect.Effect<void>;
  }
>()("@recount/desktop/RecorderPreferenceStore") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      RecorderPreferenceStore,
      Effect.gen(function* () {
        const path = yield* Path.Path;

        const document = yield* jsonDocument(
          RecorderPreferences,
          path.join(dataDirectory, "recorder-preferences.json"),
          { captureEnabled: false }
        );

        return RecorderPreferenceStore.of({
          load: document.get,
          save: (preferences) =>
            document.update(() => preferences).pipe(Effect.asVoid),
        });
      })
    );
}
