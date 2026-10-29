/// <reference types="emscripten" />

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { inject } from "@effect/vitest";
import { MemoryFS } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { Effect, FileSystem, Layer, Path } from "effect";

import { Database } from "../../src/database.ts";
import { transactionPgLayer } from "../../src/transaction.pg.ts";

const source = inject("pgliteDataDirectory");

// Read once for each test file. Each database copies these bytes into its own filesystem.
// A test project without the PGlite setup (the PostgreSQL project) can still import this file.
const migratedData =
  source === undefined
    ? undefined
    : await Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const directories = ["/pglite/data"];

        const files: Array<{
          readonly path: string;
          readonly bytes: Uint8Array;
        }> = [];

        for (const entry of yield* fs.readDirectory(source, {
          recursive: true,
        })) {
          const target = `/pglite/data/${entry}`;
          const info = yield* fs.stat(path.join(source, entry));

          if (info.type === "Directory") {
            directories.push(target);
          } else {
            files.push({
              path: target,
              bytes: yield* fs.readFile(path.join(source, entry)),
            });
          }
        }

        return { directories, files };
      }).pipe(Effect.provide(NodeServices.layer), Effect.runPromise);

/** An in-memory filesystem of its own, starting with the migrated data files. */
class MigratedMemoryFS extends MemoryFS {
  override async initialSyncFs() {
    if (this.pg === undefined) {
      throw new Error("PGlite restores its filesystem only after mounting it.");
    }

    if (migratedData === undefined) {
      throw new Error(
        "List @recount/db/tests/harness/pglite-setup as globalSetup in this package's vite.config.ts."
      );
    }

    const fs = this.pg.Module.FS;

    for (const directory of migratedData.directories) {
      fs.mkdirTree(directory);
    }

    // Copy the shared bytes. Postgres writes must not reach other tests.
    for (const file of migratedData.files) {
      fs.writeFile(file.path, file.bytes);
    }

    await Promise.resolve();
  }
}

/**
 * Provides a fresh, migrated `Database` on its own PGlite, and the real SQL
 * `Transaction`. Each acquisition owns its database and closes it with the
 * surrounding scope. Tests share no state.
 *
 * The package's Vitest config lists `pglite-setup.ts` as global setup.
 */
export const pgliteDatabaseLayer = transactionPgLayer.pipe(
  Layer.provideMerge(
    Database.layerFromDrizzle(PgliteDrizzle.makeWithDefaults())
  ),
  Layer.provide(
    Layer.unwrap(
      Effect.sync(() => PgliteClient.layer({ fs: new MigratedMemoryFS() }))
    )
  )
);
