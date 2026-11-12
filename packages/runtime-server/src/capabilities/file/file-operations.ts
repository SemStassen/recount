import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation, FileId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileStorage } from "../../file-storage/file-storage.ts";
import { CreateFileCommand } from "./commands.ts";
import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

interface FileOperationsShape {
  readonly create: CommandOperation<
    typeof CreateFileCommand,
    { id: FileId; signedUploadUrl: string }
  >;
}

export class FileOperations extends Context.Service<
  FileOperations,
  FileOperationsShape
>()("@recount/runtime-server/file/FileOperations") {
  static readonly layer = Layer.effect(
    FileOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const fileRepository = yield* FileRepository;
      const fileStorage = yield* FileStorage;
      const transaction = yield* Transaction;

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      return FileOperations.of({
        create: makeCommandOperation(
          CreateFileCommand,
          workspaceActor,
          Effect.fn("FileOperations.create")(function* ({ input }) {
            const file = yield* fileRepository
              .insert(input)
              .pipe(withTransaction);

            const signedUploadUrl = yield* fileStorage.createSignedUploadUrl({
              key: fileKey({
                workspaceId: workspaceActor.workspaceId,
                fileId: file.id,
              }),
              contentType: file.contentType,
            });

            return { id: file.id, signedUploadUrl };
          })
        ),
      });
    })
  );
}
