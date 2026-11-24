import { CreateFileCommand } from "@recount/domain/file";
import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileStorage } from "#file-storage";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

interface FileOperationsShape {
  readonly create: CommandOperation<
    typeof CreateFileCommand,
    { readonly signedUploadUrl: string }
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

      return FileOperations.of({
        create: makeCommandOperation(
          CreateFileCommand,
          workspaceActor,
          Effect.fn("FileOperations.create")(function* ({
            fileId,
            contentType,
          }) {
            const file = yield* fileRepository
              .insert({ id: fileId, contentType })
              .pipe(transaction.withTransaction(workspaceActor.workspaceId));

            const signedUploadUrl = yield* fileStorage.createSignedUploadUrl({
              key: fileKey({
                workspaceId: workspaceActor.workspaceId,
                fileId: file.id,
              }),
              contentType: file.contentType,
            });

            return { signedUploadUrl };
          })
        ),
      });
    })
  );
}
