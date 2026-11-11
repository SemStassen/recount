import {
  makeCommandOperationWithTransaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation, FileId } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileStorage } from "../../file-storage/file-storage.ts";
import { CreateFileCommand } from "./commands.ts";
import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

interface FileOperationsShape {
  /** Records the file and returns a URL that accepts its upload. */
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

      return FileOperations.of({
        create: yield* makeCommandOperationWithTransaction(
          CreateFileCommand,
          Effect.fn("FileOperations.create")(function* ({ input }) {
            const file = yield* fileRepository.insert(input);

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
