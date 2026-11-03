import { generateUuid } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema, Semaphore } from "effect";

/**
 * One JSON file that only the owner can read, holding `initial` until the first write. Writes are
 * serialized and atomic, so no writer loses a change. The file is the app's own state, so a failed
 * read or write is a defect.
 */
export const makeJsonDocument = Effect.fnUntraced(function* <A, I>(
  schema: Schema.Codec<A, I>,
  filePath: string,
  initial: A
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const codec = Schema.fromJsonString(schema);
  const writes = yield* Semaphore.make(1);
  const directory = path.dirname(filePath);

  const get = Effect.gen(function* () {
    if (!(yield* fileSystem.exists(filePath))) {
      return initial;
    }

    const contents = yield* fileSystem.readFileString(filePath);

    return yield* Schema.decodeEffect(codec)(contents);
  }).pipe(Effect.orDie);

  return {
    get,
    update: (update: (current: A) => A) =>
      writes.withPermit(
        Effect.gen(function* () {
          const current = yield* get;
          const next = update(current);
          const contents = yield* Schema.encodeEffect(codec)(next);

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
