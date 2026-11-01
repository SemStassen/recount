// oxlint-disable-next-line effecttsgo/node-builtin-import -- Effect Crypto digests one buffer; this hash streams a whole source tree.
import { createHash } from "node:crypto";

import type { PlatformError } from "effect";
import { Effect, FileSystem, Path } from "effect";

const generatedDirectories = new Set([
  ".git",
  "target",
  "node_modules",
  ".next",
  ".build",
  "coverage",
]);

/** Hashes source bytes, also of changed and new files, independently of Git history. */
export const sourceIdentity = Effect.fn("sourceIdentity")(function* (
  directory: string
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const hash = createHash("sha256");

  // Sequential traversal bounds memory and open descriptors, and keeps the hash order stable.
  const visit = Effect.fn("visit")(function* (
    relativeDirectory: string
  ): Effect.fn.Return<void, PlatformError.PlatformError> {
    const names = yield* fileSystem.readDirectory(
      path.join(directory, relativeDirectory)
    );

    for (const name of names.toSorted((left, right) =>
      left.localeCompare(right, "en")
    )) {
      // Forward slashes on every platform, so the identity does not depend on the OS.
      const relativePath =
        relativeDirectory === "" ? name : `${relativeDirectory}/${name}`;

      const absolutePath = path.join(directory, relativePath);
      const { type } = yield* fileSystem.stat(absolutePath);

      if (type === "Directory") {
        if (!generatedDirectories.has(name)) {
          yield* visit(relativePath);
        }
      } else if (type === "File") {
        const bytes = yield* fileSystem.readFile(absolutePath);
        hash.update(JSON.stringify([relativePath, bytes.length]));
        hash.update(bytes);
      } else {
        return yield* Effect.die(
          new Error(`Unsupported native source entry: ${relativePath}`)
        );
      }
    }

    return yield* Effect.void;
  });

  yield* visit("");

  return hash.digest("hex");
});
