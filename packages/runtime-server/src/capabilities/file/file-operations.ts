import * as actionCommands from "@recount/domain/file/action-commands";
import { makeCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperations } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileStorage } from "#file-storage";
import { WorkspaceTransaction } from "#workspace-transaction";
import type { WorkspaceTransactionError } from "#workspace-transaction";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

export class FileOperations extends Context.Service<
  FileOperations,
  CommandOperations<typeof actionCommands, WorkspaceTransactionError>
>()("@recount/runtime-server/file/FileOperations") {
  static readonly layer = Layer.effect(
    FileOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const fileRepository = yield* FileRepository;
      const fileStorage = yield* FileStorage;
      const workspaceTransaction = yield* WorkspaceTransaction;

      return FileOperations.of({
        "file/CreateFile": makeCommandOperation(
          actionCommands.CreateFileCommand,
          workspaceActor,
          Effect.fnUntraced(function* ({ fileId, contentType }) {
            yield* workspaceTransaction.withTransaction(
              fileRepository.insert({ id: fileId, contentType })
            );

            const signedUploadUrl = yield* fileStorage.createSignedUploadUrl({
              key: fileKey({
                workspaceId: workspaceActor.workspaceId,
                fileId,
              }),
              contentType,
            });

            return { signedUploadUrl };
          })
        ),
      });
    })
  );
}
