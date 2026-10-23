/// <reference types="emscripten" />

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { MemoryFS } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { Effect, FileSystem, Layer, Path } from "effect";
import { inject } from "vite-plus/test";

import { Database } from "../../src/database.ts";
import { TransactionPgLayer } from "../../src/transaction.pg.ts";

// Read once per test file; every database copies these bytes into its own filesystem.
const migratedData = await Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const source = inject("pgliteDataDirectory");

  if (source === undefined) {
    return yield* Effect.die(
      new Error(
        "List @recount/db/tests/harness/pglite-setup as globalSetup in this package's vite.config.ts."
      )
    );
  }

  const directories = ["/pglite/data"];

  const files: Array<{ readonly path: string; readonly bytes: Uint8Array }> =
    [];

  for (const entry of yield* fs.readDirectory(source, { recursive: true })) {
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

    const fs = this.pg.Module.FS;

    for (const directory of migratedData.directories) {
      fs.mkdirTree(directory);
    }

    // Copies, never owns, the shared bytes: Postgres writes must not reach other tests.
    for (const file of migratedData.files) {
      fs.writeFile(file.path, file.bytes);
    }

    await Promise.resolve();
  }
}

/**
 * Provides a fresh `Database` over its own PGlite, already migrated, and the
 * real SQL `Transaction` implementation. Each acquisition owns its database and
 * closes it with the surrounding scope; no state is shared between tests.
 *
 * The package's Vitest config lists `pglite-setup.ts` as global setup.
 */
export const pgliteDatabaseLayer = TransactionPgLayer.pipe(
  Layer.provideMerge(
    Database.layerFromDrizzle(PgliteDrizzle.makeWithDefaults())
  ),
  Layer.provide(
    Layer.unwrap(
      Effect.sync(() => PgliteClient.layer({ fs: new MigratedMemoryFS() }))
    )
  )
);
