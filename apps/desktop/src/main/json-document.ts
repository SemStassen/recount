import { generateUuid } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema, Semaphore } from "effect";

/** Turns the stored JSON of one version into the JSON of the next. */
export type JsonMigration = (previous: Schema.Json) => Schema.Json;

const VersionedDocument = Schema.Struct({
  version: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  value: Schema.Json,
});

const HasVersion = Schema.Struct({ version: Schema.Unknown });

const StoredJson = Schema.fromJsonString(Schema.Json);

/**
 * One JSON file that only the owner can read, holding `initial` until the first write. Writes are
 * serialized and atomic, so no writer loses a change. The file is the app's own state, so a failed
 * read or write is a defect.
 *
 * The file outlives the build that wrote it. A change to `schema` that an older file cannot decode
 * adds a migration, and the version is `1 + migrations.length`. Reads migrate older files; a file
 * from a newer build is a defect, because this build cannot know what it holds.
 */
export const makeJsonDocument = Effect.fnUntraced(function* <A, I>({
  schema,
  filePath,
  initial,
  migrations = [],
}: {
  readonly schema: Schema.Codec<A, I>;
  readonly filePath: string;
  readonly initial: A;
  readonly migrations?: ReadonlyArray<JsonMigration>;
}) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const codec = Schema.toCodecJson(schema);
  const version = 1 + migrations.length;
  const writes = yield* Semaphore.make(1);
  const directory = path.dirname(filePath);

  const get = Effect.gen(function* () {
    if (!(yield* fileSystem.exists(filePath))) {
      return initial;
    }

    const stored = yield* Schema.decodeEffect(StoredJson)(
      yield* fileSystem.readFileString(filePath)
    );

    // Files from before versions held the bare value, which never has a `version` key. They are
    // version 1. A file with that key must be a whole envelope.
    const { version: storedVersion, value } = Schema.is(HasVersion)(stored)
      ? yield* Schema.decodeUnknownEffect(VersionedDocument)(stored)
      : { version: 1, value: stored };

    if (storedVersion > version) {
      return yield* Effect.die(
        new Error(
          `${filePath} is version ${storedVersion}; this build reads up to ${version}.`
        )
      );
    }

    let migrated = value;

    for (const migrate of migrations.slice(storedVersion - 1)) {
      migrated = migrate(migrated);
    }

    return yield* Schema.decodeEffect(codec)(migrated);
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
