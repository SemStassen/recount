import { Database, filesTable } from "@recount/db";
import { File } from "@recount/domain/file";
import { FileId, WorkspaceActor, WorkspaceId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { Context, Effect, Layer, Option, Schema } from "effect";
import { SqlSchema } from "effect/sql";

const StoredFileOwner = Schema.Struct({
  workspaceId: WorkspaceId,
  contentType: File.fields.contentType,
});

interface FileRepositoryShape {
  readonly insertIfAbsent: (file: File) => Effect.Effect<boolean>;
  readonly findOwnerById: (fileId: FileId) => Effect.Effect<
    Option.Option<{
      readonly workspaceId: WorkspaceId;
      readonly contentType: File["contentType"];
    }>
  >;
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

      const insertFile = SqlSchema.findOneOption({
        Request: File,
        Result: File,
        execute: (file) =>
          database.drizzle
            .insert(filesTable)
            .values({
              ...file,
              workspaceId: workspaceActor.workspaceId,
            })
            .onConflictDoNothing({ target: filesTable.id })
            .returning()
            .execute(),
      });

      const findFileOwner = SqlSchema.findOneOption({
        Request: FileId,
        Result: StoredFileOwner,
        execute: (fileId) =>
          database.drizzle
            .select({
              workspaceId: filesTable.workspaceId,
              contentType: filesTable.contentType,
            })
            .from(filesTable)
            .where(eq(filesTable.id, fileId))
            .limit(1)
            .execute(),
      });

      return FileRepository.of({
        insertIfAbsent: Effect.fn("FileRepository.insertIfAbsent")(
          function* (file) {
            const inserted = yield* insertFile(file).pipe(Effect.orDie);

            return Option.isSome(inserted);
          }
        ),
        findOwnerById: Effect.fn("FileRepository.findOwnerById")(
          function* (fileId) {
            return yield* findFileOwner(fileId).pipe(Effect.orDie);
          }
        ),
      });
    })
  );
}
