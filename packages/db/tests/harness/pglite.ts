/// <reference types="emscripten" />

import { readFileSync } from "node:fs";
import { deserialize } from "node:v8";

import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { MemoryFS } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { Effect, Layer, Schema } from "effect";
import { inject } from "vite-plus/test";

import { Database } from "../../src/database.ts";
import { TransactionPgLayer } from "../../src/transaction.pg.ts";
import { PgliteImage } from "./pglite-setup.ts";

const image = Schema.decodeUnknownSync(PgliteImage)(
  deserialize(readFileSync(inject("pgliteImage")))
);

/** An in-memory filesystem of its own, starting as a copy of the migrated image. */
class MigratedMemoryFS extends MemoryFS {
  override async initialSyncFs() {
    if (this.pg === undefined) {
      throw new Error("PGlite restores its filesystem only after mounting it.");
    }

    const fs = this.pg.Module.FS;

    for (const directory of image.directories) {
      fs.mkdirTree(directory);
    }

    // Copies, never owns, the shared bytes: Postgres writes must not reach other tests.
    for (const file of image.files) {
      fs.writeFile(file.path, file.bytes);
      fs.utime(file.path, file.modifiedAt, file.modifiedAt);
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
