import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { Effect, Schema } from "effect";

import type { TrackerStoredState } from "./controller.ts";
import { TrackerStoredStateSchema } from "./controller.ts";

export class TrackerStorageError extends Schema.TaggedError<TrackerStorageError>()(
  "desktop/TrackerStorageError",
  { cause: Schema.Unknown }
) {}

export interface TrackerStorage {
  readonly load: Effect.Effect<
    TrackerStoredState | undefined,
    TrackerStorageError
  >;
  readonly save: (
    state: TrackerStoredState
  ) => Effect.Effect<void, TrackerStorageError>;
}

export const makeTrackerStorage = (dataDirectory: string): TrackerStorage => {
  const statePath = path.join(dataDirectory, "tracker-state.json");

  return {
    load: Effect.tryPromise({
      try: async (): Promise<TrackerStoredState | undefined> => {
        let contents: string | undefined;
        try {
          contents = await readFile(statePath, "utf-8");
        } catch (error) {
          if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "ENOENT"
          ) {
            contents = undefined;
          } else {
            throw error;
          }
        }
        if (contents === undefined) {
          return undefined;
        }
        return await Schema.decodeUnknownPromise(TrackerStoredStateSchema)(
          JSON.parse(contents)
        );
      },
      catch: (cause) => new TrackerStorageError({ cause }),
    }),
    save: (state) =>
      Effect.tryPromise({
        try: async () => {
          await mkdir(dataDirectory, { recursive: true, mode: 0o700 });
          const temporaryPath = path.join(
            dataDirectory,
            `.tracker-state-${randomUUID()}.json`
          );
          try {
            await writeFile(temporaryPath, JSON.stringify(state), {
              encoding: "utf-8",
              mode: 0o600,
            });
            await rename(temporaryPath, statePath);
          } finally {
            await rm(temporaryPath, { force: true });
          }
        },
        catch: (cause) => new TrackerStorageError({ cause }),
      }),
  };
};
