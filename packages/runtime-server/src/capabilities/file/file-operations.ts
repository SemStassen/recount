import {
  CreateFileCommand,
  FileAlreadyExistsError,
} from "@recount/domain/file";
import {
  makeCommandOperation,
  Transaction,
  WorkspaceActor,
} from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer, Option } from "effect";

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

      const withTransaction = transaction.withTransaction(
        workspaceActor.workspaceId
      );

      return FileOperations.of({
        create: makeCommandOperation(
          CreateFileCommand,
          workspaceActor,
          Effect.fn("FileOperations.create")(function* ({
            fileId,
            contentType,
          }) {
            yield* withTransaction(
              Effect.gen(function* () {
                const inserted = yield* fileRepository.insertIfAbsent({
                  id: fileId,
                  contentType,
                });

                if (!inserted) {
                  const maybeOwner =
                    yield* fileRepository.findOwnerById(fileId);

                  if (Option.isNone(maybeOwner)) {
                    return yield* new FileAlreadyExistsError({ fileId });
                  }

                  const owner = maybeOwner.value;

                  if (
                    owner.workspaceId !== workspaceActor.workspaceId ||
                    owner.contentType !== contentType
                  ) {
                    return yield* new FileAlreadyExistsError({ fileId });
                  }
                }

                return yield* Effect.void;
              })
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
