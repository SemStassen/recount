/// <reference types="emscripten" />

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { serialize } from "node:v8";

import * as PgliteClient from "@effect/sql-pglite/PgliteClient";
import { PGlite } from "@electric-sql/pglite";
import * as PgliteDrizzle from "drizzle-orm/effect-pglite";
import { migrate } from "drizzle-orm/effect-pglite/migrator";
import { Effect, Schema } from "effect";
import type { TestProject } from "vite-plus/test/node";

/** PGlite's data directory after every migration, as plain files. */
export const PgliteImage = Schema.Struct({
  directories: Schema.Array(Schema.String),
  files: Schema.Array(
    Schema.Struct({
      path: Schema.String,
      bytes: Schema.Uint8Array,
      modifiedAt: Schema.Finite,
    })
  ),
});

declare module "vite-plus/test" {
  interface ProvidedContext {
    pgliteImage: string;
  }
}

/**
 * Vitest global setup: migrates PGlite once per run, before any test starts,
 * and hands every worker the path of that run's image.
 */
export default async function setup(project: TestProject) {
  const directory = await mkdtemp(path.join(tmpdir(), "recount-pglite-"));
  const imagePath = path.join(directory, "migrated.bin");
  const pglite = new PGlite();

  try {
    await Effect.runPromise(
      Effect.gen(function* () {
        yield* migrate(yield* PgliteDrizzle.makeWithDefaults(), {
          migrationsFolder: path.join(import.meta.dirname, "../../migrations"),
          migrationsTable: "__drizzle_migrations__",
        });
      }).pipe(Effect.provide(PgliteClient.layer({ liveClient: pglite })))
    );

    // Files are captured once here so each test copies them instead of
    // unpacking a tar archive.
    const fs = pglite.Module.FS;
    const directories: Array<string> = [];
    const files: Array<(typeof PgliteImage.Type)["files"][number]> = [];

    const capture = (current: string) => {
      directories.push(current);

      for (const name of fs.readdir(current)) {
        const entry = `${current}/${name}`;
        const stat = fs.stat(entry);

        if (name === "." || name === "..") {
          continue;
        }

        if (fs.isDir(stat.mode)) {
          capture(entry);
        } else {
          files.push({
            path: entry,
            bytes: fs.readFile(entry),
            modifiedAt: stat.mtime.getTime(),
          });
        }
      }
    };

    capture("/pglite/data");
    await writeFile(
      imagePath,
      serialize({ directories, files } satisfies typeof PgliteImage.Type)
    );
  } finally {
    await pglite.close();
  }

  project.provide("pgliteImage", imagePath);

  return async () => {
    await rm(directory, { recursive: true, force: true });
  };
}
