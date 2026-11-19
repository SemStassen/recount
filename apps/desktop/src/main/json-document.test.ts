import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Exit, FileSystem, Path, Schema } from "effect";

import { makeJsonDocument } from "./json-document.ts";

const Settings = Schema.Struct({ reminderMinutes: Schema.Int });

const SettingsVersion1 = Schema.Struct({ reminderHours: Schema.Int });

const withDocumentFile = Effect.fnUntraced(
  function* <A, E, R>(use: (filePath: string) => Effect.Effect<A, E, R>) {
    const fileSystem = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fileSystem.makeTempDirectoryScoped();

    return yield* use(path.join(directory, "settings.json"));
  },
  Effect.scoped,
  Effect.provide(NodeServices.layer)
);

describe("JSON document", () => {
  it.live("migrates a file that an older build wrote", () =>
    withDocumentFile((filePath) =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        // Version 1 stored hours; version 2 stores minutes.
        yield* fileSystem.writeFileString(
          filePath,
          JSON.stringify({ version: 1, value: { reminderHours: 9 } })
        );

        const document = yield* makeJsonDocument({
          schema: Settings,
          filePath,
          initial: { reminderMinutes: 0 },
          migrations: [
            (previous) => {
              const { reminderHours } =
                Schema.decodeUnknownSync(SettingsVersion1)(previous);

              return { reminderMinutes: reminderHours * 60 };
            },
          ],
        });

        expect(yield* document.get).toStrictEqual({ reminderMinutes: 540 });

        yield* document.update((settings) => settings);

        expect(
          JSON.parse(yield* fileSystem.readFileString(filePath))
        ).toStrictEqual({ version: 2, value: { reminderMinutes: 540 } });
      })
    )
  );

  it.live("reads a file from before versions as version 1", () =>
    withDocumentFile((filePath) =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        yield* fileSystem.writeFileString(
          filePath,
          JSON.stringify({ reminderMinutes: 30 })
        );

        const document = yield* makeJsonDocument({
          schema: Settings,
          filePath,
          initial: { reminderMinutes: 0 },
        });

        expect(yield* document.get).toStrictEqual({ reminderMinutes: 30 });
      })
    )
  );

  it.live("refuses a file that a newer build wrote", () =>
    withDocumentFile((filePath) =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        yield* fileSystem.writeFileString(
          filePath,
          JSON.stringify({ version: 2, value: { reminderMinutes: 30 } })
        );

        const document = yield* makeJsonDocument({
          schema: Settings,
          filePath,
          initial: { reminderMinutes: 0 },
        });

        const exit = yield* Effect.exit(document.get);

        expect(Exit.hasDies(exit)).toBe(true);
      })
    )
  );

  it.live.each([
    ["a version below 1", { version: 0, value: { reminderMinutes: 30 } }],
    ["a malformed envelope", { version: "2", value: { reminderMinutes: 30 } }],
  ])("refuses a file with %s", ([, contents]) =>
    withDocumentFile((filePath) =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        yield* fileSystem.writeFileString(filePath, JSON.stringify(contents));

        const document = yield* makeJsonDocument({
          schema: Settings,
          filePath,
          initial: { reminderMinutes: 0 },
        });

        const exit = yield* Effect.exit(document.get);

        expect(Exit.hasDies(exit)).toBe(true);
      })
    )
  );
});
