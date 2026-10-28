import { Database, filesTable } from "@recount/db";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";
import { SqlSchema } from "effect/sql";

import { File } from "./file.ts";

interface FileRepositoryShape {
  readonly insert: (file: File) => Effect.Effect<void>;
}

export class FileRepository extends Context.Service<
  FileRepository,
  FileRepositoryShape
>()("@recount/runtime-server/FileRepository") {
  static readonly layer = Layer.effect(
    FileRepository,
    Effect.gen(function* () {
      const database = yield* Database;
      const workspaceActor = yield* WorkspaceActor;

      const insert = SqlSchema.void({
        Request: File,
        execute: (file) =>
          database.drizzle
            .insert(filesTable)
            .values({
              workspaceId: workspaceActor.workspaceId,
              ...file,
            })
            .execute(),
      });

      return FileRepository.of({
        insert: (file) => insert(file).pipe(Effect.orDie),
      });
    })
  );
}
