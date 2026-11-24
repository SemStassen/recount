import { CreateFileCommand } from "@recount/domain/file";
import { makePreparedCommandOperation, WorkspaceActor } from "@recount/kernel";
import type { CommandOperation } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileStorage } from "#file-storage";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

interface FileOperationsShape {
  readonly create: CommandOperation<typeof CreateFileCommand>;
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
        create: makePreparedCommandOperation(
          CreateFileCommand,
          workspaceActor,
          Effect.fn("FileOperations.create")(function* ({
            fileId,
            contentType,
          }) {
            // Signed before the File exists, so a retry replays this URL instead of signing again.
            const signedUploadUrl = yield* fileStorage.createSignedUploadUrl({
              key: fileKey({ workspaceId: workspaceActor.workspaceId, fileId }),
              contentType,
            });

            return () =>
              fileRepository
                .insert({ id: fileId, contentType })
                .pipe(Effect.as({ signedUploadUrl }));
          })
        ),
      });
    })
  );
}
