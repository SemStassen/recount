import { generateUUID } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema, Semaphore } from "effect";

/**
 * One JSON file that only the owner can read. The app reads and replaces it as a whole. It holds
 * `initial` until the first write. Writes are serialized and replace the file atomically, so no
 * writer loses a change of a different writer. The file is the app's own state. Thus a failed read
 * or write is a defect, not an error that callers handle.
 */
export const makeJsonDocument = <A, I>(
  schema: Schema.Codec<A, I>,
  filePath: string,
  initial: A
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const codec = Schema.fromJsonString(schema);
    const writes = yield* Semaphore.make(1);
    const directory = path.dirname(filePath);

    const get = Effect.gen(function* () {
      if (!(yield* fs.exists(filePath))) {
        return initial;
      }

      return yield* Schema.decodeEffect(codec)(
        yield* fs.readFileString(filePath)
      );
    }).pipe(Effect.orDie);

    return {
      get,
      update: (update: (current: A) => A) =>
        writes.withPermit(
          Effect.gen(function* () {
            const next = update(yield* get);
            const contents = yield* Schema.encodeEffect(codec)(next);

            yield* fs.makeDirectory(directory, {
              recursive: true,
              mode: 0o700,
            });

            yield* Effect.acquireUseRelease(
              Effect.succeed(path.join(directory, `.${generateUUID()}.tmp`)),
              (temporary) =>
                fs
                  .writeFileString(temporary, contents, { mode: 0o600 })
                  .pipe(Effect.andThen(fs.rename(temporary, filePath))),
              (temporary) =>
                fs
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
