/// <reference types="emscripten" />

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { PGlite } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { migrate } from "drizzle-orm/effect-pglite/migrator";
import type { PlatformError } from "effect";
import { Effect, Exit, FileSystem, Path, Scope } from "effect";
import type { TestProject } from "vite-plus/test/node";

declare module "vite-plus/test" {
  interface ProvidedContext {
    pgliteDataDirectory: string;
  }
}

/**
 * Vitest global setup: migrates PGlite once per run, before any test starts,
 * and hands every worker a directory holding the migrated data files.
 */
export default async function setup(project: TestProject) {
  const scope = Scope.makeUnsafe();

  const dataDirectory = await Effect.runPromise(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const directory = yield* fs.makeTempDirectoryScoped({
        prefix: "recount-pglite-",
      });

      yield* Effect.gen(function* () {
        const pglite = yield* Effect.acquireRelease(
          Effect.sync(() => new PGlite()),
          (client) =>
            Effect.promise(async () => {
              await client.close();
            })
        );

        yield* Effect.gen(function* () {
          yield* migrate(yield* PgliteDrizzle.makeWithDefaults(), {
            migrationsFolder: path.join(
              import.meta.dirname,
              "../../migrations"
            ),
            migrationsTable: "__drizzle_migrations__",
          });
        }).pipe(Effect.provide(PgliteClient.layer({ liveClient: pglite })));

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
                yield* fs.makeDirectory(target);
                yield* copy(entry);
              } else {
                yield* fs.writeFile(target, memory.readFile(source));
                yield* fs.utimes(target, stat.atime, stat.mtime);
              }
            }),
            { concurrency: 1, discard: true }
          );

        yield* copy("");
      }).pipe(Effect.scoped);

      return directory;
    }).pipe(Scope.provide(scope), Effect.provide(NodeServices.layer))
  );

  project.provide("pgliteDataDirectory", dataDirectory);

  return async () => {
    await Effect.runPromise(Scope.close(scope, Exit.void));
  };
}
