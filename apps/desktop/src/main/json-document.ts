import { generateUUID } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema, Semaphore } from "effect";

/**
 * One owner-only JSON file read and replaced as a whole, holding `initial` until the first
 * write. Writes replace the file atomically and are serialized, so two writers never lose each
 * other's change. The file is the app's own state, so failing to read or write it is a defect,
 * not an error callers handle.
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
