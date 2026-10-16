import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { sourceIdentity } from "./source-identity.ts";

describe("native source identity", () => {
  it.live("tracks edits, additions, deletions, paths, and notices", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();

      const identity = Effect.tryPromise(
        async () => await sourceIdentity(directory)
      );

      const file = path.join(directory, "Cargo.lock");

      yield* fs.writeFileString(file, "original");
      const original = yield* identity;
      expect(yield* identity).toBe(original);

      yield* fs.writeFileString(file, "modified");
      expect(yield* identity).not.toBe(original);
      yield* fs.writeFileString(file, "original");
      expect(yield* identity).toBe(original);

      const notice = path.join(directory, "LICENSE.md");
      yield* fs.writeFileString(notice, "MIT");
      expect(yield* identity).not.toBe(original);
      yield* fs.remove(notice);
      expect(yield* identity).toBe(original);

      yield* fs.rename(file, path.join(directory, "Cargo.toml"));
      expect(yield* identity).not.toBe(original);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );

  it.live("ignores Cargo output while retaining tracked dist assets", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped();

      const identity = Effect.tryPromise(
        async () => await sourceIdentity(directory)
      );

      const original = yield* identity;

      yield* fs.makeDirectory(path.join(directory, "target/release"), {
        recursive: true,
      });
      yield* fs.writeFileString(
        path.join(directory, "target/release/screenpipe"),
        "binary"
      );
      expect(yield* identity).toBe(original);

      yield* fs.makeDirectory(path.join(directory, "dist"));
      yield* fs.writeFileString(path.join(directory, "dist/asset.js"), "asset");
      expect(yield* identity).not.toBe(original);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
