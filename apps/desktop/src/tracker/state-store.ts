import {
  CapturePreference,
  ScreenObservationAuthorization,
} from "@recount/interface/platform";
import { generateUUID } from "@recount/kernel";
import { Context, Effect, FileSystem, Layer, Path, Schema } from "effect";

export interface TrackerStoredState {
  readonly capturePreference: typeof CapturePreference.Type;
  readonly authorization: typeof ScreenObservationAuthorization.Type;
}

export const TrackerStoredStateSchema = Schema.Struct({
  capturePreference: CapturePreference,
  authorization: ScreenObservationAuthorization,
});

export class TrackerStateStoreError extends Schema.TaggedError<TrackerStateStoreError>()(
  "desktop/TrackerStateStoreError",
  { cause: Schema.Unknown }
) {}

export interface TrackerStateStoreShape {
  readonly load: Effect.Effect<
    TrackerStoredState | null,
    TrackerStateStoreError
  >;
  readonly save: (
    state: TrackerStoredState
  ) => Effect.Effect<void, TrackerStateStoreError>;
}

export class TrackerStateStore extends Context.Service<
  TrackerStateStore,
  TrackerStateStoreShape
>()("@recount/desktop/TrackerStateStore") {
  static readonly layer = (dataDirectory: string) =>
    Layer.effect(
      TrackerStateStore,
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const statePath = path.join(dataDirectory, "tracker-state.json");

        return TrackerStateStore.of({
          load: Effect.gen(function* () {
            if (yield* fileSystem.exists(statePath)) {
              const contents = yield* fileSystem.readFileString(statePath);

              const stored = yield* Schema.decodeUnknownEffect(
                Schema.fromJsonString(TrackerStoredStateSchema)
              )(contents);
              // Disk state restores preference, never authority. Authorization verifies
              // the encrypted credential with the backend before capture can resume.
              return {
                ...stored,
                authorization: { state: "signedOut" as const },
              };
            }

            return null;
          }).pipe(
            Effect.mapError((cause) => new TrackerStateStoreError({ cause }))
          ),

          save: (state: TrackerStoredState) =>
            Effect.gen(function* () {
              yield* fileSystem.makeDirectory(dataDirectory, {
                recursive: true,
                mode: 0o700,
              });

              const id = generateUUID();
              const temporaryPath = path.join(
                dataDirectory,
                `.tracker-state-${id}.json`
              );

              yield* fileSystem.writeFileString(
                temporaryPath,
                JSON.stringify(state),
                { mode: 0o600 }
              );

              yield* fileSystem
                .rename(temporaryPath, statePath)
                .pipe(
                  Effect.ensuring(
                    fileSystem
                      .remove(temporaryPath, { force: true })
                      .pipe(Effect.orDie)
                  )
                );
            }).pipe(
              Effect.mapError((cause) => new TrackerStateStoreError({ cause }))
            ),
        });
      })
    );
}
