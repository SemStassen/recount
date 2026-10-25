import { generateUUID } from "@recount/kernel";
import { Effect, FileSystem, Path, Schema } from "effect";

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
