import { Database, filesTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import type { WorkspaceWriteOrder } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { File } from "./file.ts";

interface FileRepositoryShape {
  readonly insert: (
    file: File
  ) => Effect.Effect<File, never, WorkspaceWriteOrder>;
}

export class FileRepository extends Context.Service<
  FileRepository,
  FileRepositoryShape
>()("@recount/runtime-server/file/FileRepository") {
  static readonly layer = Layer.effect(
    FileRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insertFile = SqlSchema.findOne({
        Request: File,
        Result: File,
        execute: (file) =>
          database.drizzle
            .insert(filesTable)
            .values({
              ...file,
              workspaceId: workspaceActor.workspaceId,
            })
            .returning()
            .execute(),
      });

      return FileRepository.of({
        insert: Effect.fn("FileRepository.insert")(function* (file) {
          return yield* insertFile(file).pipe(Effect.orDie);
        }),
      });
    })
  );
}
