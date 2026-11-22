import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Exit, FileSystem, Path, Schema } from "effect";

import { makeJsonDocument } from "./json-document.ts";

const Settings = Schema.Struct({ reminderMinutes: Schema.Int });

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
  it.live("stores the value in a versioned envelope and reads it back", () =>
    withDocumentFile((filePath) =>
      Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const document = yield* makeJsonDocument({
          schema: Settings,
          filePath,
          initial: { reminderMinutes: 0 },
        });

        yield* document.update(() => ({ reminderMinutes: 540 }));

        expect(
          JSON.parse(yield* fileSystem.readFileString(filePath))
        ).toStrictEqual({ version: 1, value: { reminderMinutes: 540 } });
        expect(yield* document.get).toStrictEqual({ reminderMinutes: 540 });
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
    ["a bare value without an envelope", { reminderMinutes: 30 }],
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
