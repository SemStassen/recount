/// <reference types="emscripten" />

import * as NodeServices from "@effect/platform-node/NodeServices";
import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { MemoryFS } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { Effect, FileSystem, Layer, Option, Path } from "effect";
import { inject } from "vite-plus/test";

import { Database } from "../../src/database.ts";
import { TransactionPgLayer } from "../../src/transaction.pg.ts";

interface DataFile {
  readonly path: string;
  readonly bytes: Uint8Array;
  readonly modifiedAt: Date;
}

/** An in-memory filesystem of its own, starting with the migrated data files. */
class MigratedMemoryFS extends MemoryFS {
  private readonly directories: ReadonlyArray<string>;
  private readonly files: ReadonlyArray<DataFile>;

  constructor(
    directories: ReadonlyArray<string>,
    files: ReadonlyArray<DataFile>
  ) {
    super();
    this.directories = directories;
    this.files = files;
  }

  override async initialSyncFs() {
    if (this.pg === undefined) {
      throw new Error("PGlite restores its filesystem only after mounting it.");
    }

    const fs = this.pg.Module.FS;

    for (const directory of this.directories) {
      fs.mkdirTree(directory);
    }

    for (const file of this.files) {
      fs.writeFile(file.path, file.bytes);
      fs.utime(file.path, file.modifiedAt.getTime(), file.modifiedAt.getTime());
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
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const source = inject("pgliteDataDirectory");
        const directories = ["/pglite/data"];
        const files: Array<DataFile> = [];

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
              modifiedAt: Option.getOrThrow(info.mtime),
            });
          }
        }

        return PgliteClient.layer({
          fs: new MigratedMemoryFS(directories, files),
        });
      })
    )
  ),
  Layer.provide(NodeServices.layer)
);
