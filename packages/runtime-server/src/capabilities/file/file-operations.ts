import * as actionCommands from "@recount/domain/file/action-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { makeActionOperation } from "#command/action-operation";
import type { ActionOperations } from "#command/action-operation";
import { FileStorage } from "#file-storage";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

export class FileOperations extends Context.Service<
  FileOperations,
  ActionOperations<typeof actionCommands>
>()("@recount/runtime-server/file/FileOperations") {
  static readonly layer = Layer.effect(
    FileOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const fileRepository = yield* FileRepository;
      const fileStorage = yield* FileStorage;

      return FileOperations.of({
        "file/CreateFile": makeActionOperation(
          actionCommands.CreateFileCommand,
          workspaceActor,
          {
            prepare: ({ fileId, contentType }) =>
              fileStorage.createSignedUploadUrl({
                key: fileKey({
                  workspaceId: workspaceActor.workspaceId,
                  fileId,
                }),
                contentType,
              }),
            apply: ({ fileId, contentType }, { prepared: signedUploadUrl }) =>
              fileRepository
                .insert({ id: fileId, contentType })
                .pipe(Effect.as({ signedUploadUrl })),
          }
        ),
      });
    })
  );
}
