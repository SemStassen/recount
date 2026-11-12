/// <reference types="emscripten" />

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { PGlite } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { migrate } from "drizzle-orm/effect-pglite/migrator";
import type { PlatformError } from "effect";
import { Effect, Exit, FileSystem, Path, Scope } from "effect";
import type { TestProject } from "vite-plus/test/node";

import { migrationsTable } from "../../src/migrations.ts";
import { writeOrderGuard } from "./write-order-guard.ts";

declare module "@effect/vitest" {
  interface ProvidedContext {
    pgliteDataDirectory: string;
  }
}

const writeMigratedDataFiles = Effect.fnUntraced(function* (directory: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const pglite = yield* Effect.acquireRelease(
    Effect.sync(() => new PGlite()),
    (client) =>
      Effect.promise(async () => {
        await client.close();
      })
  );

  yield* PgliteDrizzle.makeWithDefaults().pipe(
    Effect.flatMap((database) =>
      migrate(database, {
        migrationsFolder: path.join(import.meta.dirname, "../../migrations"),
        migrationsTable,
      }).pipe(
        Effect.andThen(
          Effect.forEach(
            writeOrderGuard,
            (statement) => database.execute(statement),
            {
              concurrency: 1,
            }
          )
        )
      )
    ),
    Effect.provide(PgliteClient.layer({ liveClient: pglite }))
  );

  // Plain files, so each test copies them instead of unpacking a tar archive.
  const memory = pglite.Module.FS;

  const copy = (
    relative: string
  ): Effect.Effect<void, PlatformError.PlatformError> =>
    Effect.forEach(
      memory
        .readdir(`/pglite/data${relative}`)
        .filter((name) => name !== "." && name !== ".."),
      Effect.fnUntraced(function* (name) {
        const entry = `${relative}/${name}`;
        const source = `/pglite/data${entry}`;
        const target = path.join(directory, entry);
        const stat = memory.stat(source);

        if (memory.isDir(stat.mode)) {
          yield* fileSystem.makeDirectory(target);
          yield* copy(entry);
        } else {
          yield* fileSystem.writeFile(target, memory.readFile(source));
        }
      }),
      { concurrency: 1, discard: true }
    );

  yield* copy("");
}, Effect.scoped);

/**
 * Vitest global setup. It migrates PGlite once for each run, before tests
 * start. It gives each worker a directory with the migrated data files. The
 * directory stays until the run's teardown.
 */
export async function setup(project: TestProject) {
  const scope = Scope.makeUnsafe();

  const dataDirectory = await Effect.runPromise(
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;

      const directory = yield* fileSystem.makeTempDirectoryScoped({
        prefix: "recount-pglite-",
      });

      yield* writeMigratedDataFiles(directory);

      return directory;
    }).pipe(Scope.provide(scope), Effect.provide(NodeServices.layer))
  );

  project.provide("pgliteDataDirectory", dataDirectory);

  return async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  };
}
