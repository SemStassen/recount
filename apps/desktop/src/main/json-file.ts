import { generateUUID } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema, Semaphore } from "effect";

/** Owner-only JSON files for local application state. Writes replace the file atomically. */
export const jsonFile = <A, I>(schema: Schema.Codec<A, I>) => {
  const codec = Schema.fromJsonString(schema);

  return {
    /** Null when the file does not exist yet. */
    read: (filePath: string) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;

        if (!(yield* fs.exists(filePath))) {
          return null;
        }

        return yield* Schema.decodeEffect(codec)(
          yield* fs.readFileString(filePath)
        );
      }),
    write: (filePath: string, value: A) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const directory = path.dirname(filePath);
        const contents = yield* Schema.encodeEffect(codec)(value);

        yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });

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
      }),
  };
};

/**
 * One JSON file read and replaced as a whole, holding `initial` until the first write. Updates
 * are serialized, so two writers never lose each other's change. The file is the app's own
 * state, so failing to read or write it is a defect, not an error callers handle.
 */
export const jsonDocument = <A, I>(
  schema: Schema.Codec<A, I>,
  filePath: string,
  initial: A
) =>
  Effect.gen(function* () {
    const file = jsonFile(schema);
    const writes = yield* Semaphore.make(1);
    const services = yield* Effect.context<FileSystem.FileSystem | Path.Path>();

    const get = file.read(filePath).pipe(
      Effect.map((value) => value ?? initial),
      Effect.provideContext(services),
      Effect.orDie
    );

    return {
      get,
      update: (update: (current: A) => A) =>
        writes.withPermit(
          Effect.gen(function* () {
            const next = update(yield* get);

            yield* file
              .write(filePath, next)
              .pipe(Effect.provideContext(services), Effect.orDie);

            return next;
          })
        ),
    };
  });
