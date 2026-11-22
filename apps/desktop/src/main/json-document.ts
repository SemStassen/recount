import { generateUuid } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema, Semaphore } from "effect";

const VersionedDocument = Schema.Struct({
  version: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  value: Schema.Json,
});

const StoredDocument = Schema.fromJsonString(VersionedDocument);

/**
 * One JSON file that only the owner can read, holding `initial` until the first write. Writes are
 * serialized and atomic, so no writer loses a change. The file is the app's own state, so a failed
 * read or write is a defect.
 *
 * The file outlives the build that wrote it, so it carries a version. Every build so far writes
 * version 1; the first change to `schema` after a release that an older file cannot decode adds
 * migrations here. A file from a newer build is a defect, because this build cannot know what it holds.
 */
export const makeJsonDocument = Effect.fnUntraced(function* <A, I>({
  schema,
  filePath,
  initial,
}: {
  readonly schema: Schema.Codec<A, I>;
  readonly filePath: string;
  readonly initial: A;
}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const codec = Schema.toCodecJson(schema);
  const version = 1;
  const writes = yield* Semaphore.make(1);
  const directory = path.dirname(filePath);

  const get = Effect.gen(function* () {
    if (!(yield* fileSystem.exists(filePath))) {
      return initial;
    }

    const { version: storedVersion, value } = yield* Schema.decodeEffect(
      StoredDocument
    )(yield* fileSystem.readFileString(filePath));

    if (storedVersion > version) {
      return yield* Effect.die(
        new Error(
          `${filePath} is version ${storedVersion}; this build reads up to ${version}.`
        )
      );
    }

    return yield* Schema.decodeEffect(codec)(value);
  }).pipe(Effect.orDie);

  return {
    get,
    update: (update: (current: A) => A) =>
      writes.withPermit(
        Effect.gen(function* () {
          const current = yield* get;
          const next = update(current);

          const contents = JSON.stringify({
            version,
            value: yield* Schema.encodeEffect(codec)(next),
          });

          yield* fileSystem.makeDirectory(directory, {
            recursive: true,
            mode: 0o700,
          });

          yield* Effect.acquireUseRelease(
            Effect.succeed(path.join(directory, `.${generateUuid()}.tmp`)),
            (temporary) =>
              fileSystem
                .writeFileString(temporary, contents, { mode: 0o600 })
                .pipe(Effect.andThen(fileSystem.rename(temporary, filePath))),
            (temporary) =>
              fileSystem
                .remove(temporary, { force: true })
                .pipe(
                  Effect.catch((error) =>
                    Effect.logWarning(
                      "[desktop] could not remove a temporary file.",
                      temporary,
                      error
                    )
                  )
                )
          );

          return next;
        }).pipe(Effect.orDie)
      ),
  };
});
