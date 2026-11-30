import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import type { PlatformError } from "effect";
import { Effect, FileSystem, Path } from "effect";

const removableDirectories = new Set([
  ".cache",
  ".tanstack",
  ".turbo",
  ".vite",
  ".vite-plus",
  "coverage",
  "dist",
  "dist-ssr",
  "node_modules",
]);

const skippedDirectories = new Set([".agent_sources", ".git"]);

const removableFileSuffixes = new Set([".log", ".tsbuildinfo"]);

const shouldRemoveFile = (name: string) => {
  for (const suffix of removableFileSuffixes) {
    if (name.endsWith(suffix)) {
      return true;
    }
  }

  return false;
};

const clean = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const rootDirectory = yield* path.fromFileUrl(
    new URL("../..", import.meta.url)
  );

  const removePath = Effect.fn("removePath")(function* (targetPath: string) {
    yield* fileSystem.remove(targetPath, { force: true, recursive: true });
    yield* Effect.log(`Removed ${path.relative(rootDirectory, targetPath)}`);
  });

  const cleanDirectory = Effect.fn("cleanDirectory")(function* (
    directory: string
  ): Effect.fn.Return<void, PlatformError.PlatformError> {
    const entries = yield* fileSystem.readDirectory(directory);
    yield* Effect.forEach(
      entries,
      (name) =>
        Effect.gen(function* () {
          const entryPath = path.join(directory, name);
          const entry = yield* fileSystem.stat(entryPath);

          if (entry.type === "Directory") {
            if (
              skippedDirectories.has(name) ||
              entryPath ===
                path.join(
                  rootDirectory,
                  "apps",
                  "desktop",
                  "native",
                  "screenpipe"
                )
            ) {
              return;
            }

            if (removableDirectories.has(name)) {
              yield* removePath(entryPath);

              return;
            }

            yield* cleanDirectory(entryPath);
          } else if (entry.type === "File" && shouldRemoveFile(name)) {
            yield* removePath(entryPath);
          }
        }),
      { concurrency: "unbounded", discard: true }
    );
  });

  yield* cleanDirectory(rootDirectory);
});

BunRuntime.runMain(clean.pipe(Effect.provide(BunServices.layer)));
