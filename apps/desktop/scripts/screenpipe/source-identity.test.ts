import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { Effect, FileSystem, Path } from "effect";

import { sourceIdentity } from "./source-identity.ts";

describe("native source identity", () => {
  it.live("tracks edits, additions, deletions, paths, and notices", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fileSystem.makeTempDirectoryScoped();

      const identity = sourceIdentity(directory);

      const file = path.join(directory, "Cargo.lock");

      yield* fileSystem.writeFileString(file, "original");
      const original = yield* identity;
      expect(yield* identity).toBe(original);

      yield* fileSystem.writeFileString(file, "modified");
      expect(yield* identity).not.toBe(original);
      yield* fileSystem.writeFileString(file, "original");
      expect(yield* identity).toBe(original);

      const notice = path.join(directory, "LICENSE.md");
      yield* fileSystem.writeFileString(notice, "MIT");
      expect(yield* identity).not.toBe(original);
      yield* fileSystem.remove(notice);
      expect(yield* identity).toBe(original);

      yield* fileSystem.rename(file, path.join(directory, "Cargo.toml"));
      expect(yield* identity).not.toBe(original);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );

  it.live("ignores Cargo output while retaining tracked dist assets", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fileSystem.makeTempDirectoryScoped();

      const identity = sourceIdentity(directory);

      const original = yield* identity;

      yield* fileSystem.makeDirectory(path.join(directory, "target/release"), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(
        path.join(directory, "target/release/screenpipe"),
        "binary"
      );
      expect(yield* identity).toBe(original);

      yield* fileSystem.makeDirectory(path.join(directory, "dist"));
      yield* fileSystem.writeFileString(
        path.join(directory, "dist/asset.js"),
        "asset"
      );
      expect(yield* identity).not.toBe(original);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  );
});
