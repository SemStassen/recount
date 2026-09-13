import { Crypto, Effect, FileSystem, Path, Schema } from "effect";

import type { TrackerStoredState } from "./controller.ts";
import { TrackerStoredStateSchema } from "./controller.ts";

class TrackerStorageError extends Schema.TaggedError<TrackerStorageError>()(
  "desktop/TrackerStorageError",
  { cause: Schema.Unknown }
) {}

interface TrackerStorage {
  readonly load: Effect.Effect<
    TrackerStoredState | undefined,
    TrackerStorageError
  >;
  readonly save: (
    state: TrackerStoredState
  ) => Effect.Effect<void, TrackerStorageError>;
}

export const makeTrackerStorage = Effect.fn("makeTrackerStorage")(function* (
  dataDirectory: string
) {
  const crypto = yield* Crypto.Crypto;
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const statePath = path.join(dataDirectory, "tracker-state.json");

  return {
    load: Effect.gen(function* () {
      let state: TrackerStoredState | undefined;
      if (yield* fileSystem.exists(statePath)) {
        const contents = yield* fileSystem.readFileString(statePath);
        state = yield* Schema.decodeUnknownEffect(
          Schema.fromJsonString(TrackerStoredStateSchema)
        )(contents);
      }
      return state;
    }).pipe(Effect.mapError((cause) => new TrackerStorageError({ cause }))),
    save: (state: TrackerStoredState) =>
      Effect.gen(function* () {
        yield* fileSystem.makeDirectory(dataDirectory, {
          recursive: true,
          mode: 0o700,
        });
        const id = yield* crypto.randomUUIDv4;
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
      }).pipe(Effect.mapError((cause) => new TrackerStorageError({ cause }))),
  } satisfies TrackerStorage;
});
