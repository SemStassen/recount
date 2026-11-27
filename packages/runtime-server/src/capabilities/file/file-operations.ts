import * as actionCommands from "@recount/domain/file/action-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperations } from "#command/workspace-action-operation";
import { FileStorage } from "#file-storage";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

export class FileOperations extends Context.Service<
  FileOperations,
  WorkspaceActionOperations<typeof actionCommands>
>()("@recount/runtime-server/file/FileOperations") {
  static readonly layer = Layer.effect(
    FileOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const fileRepository = yield* FileRepository;
      const fileStorage = yield* FileStorage;

      return FileOperations.of({
        "file/CreateFile": makeWorkspaceActionOperation(
          actionCommands.CreateFileCommand,
          workspaceActor,
          {
            *prepare({ fileId, contentType }) {
              return yield* fileStorage.createSignedUploadUrl({
                key: fileKey({
                  workspaceId: workspaceActor.workspaceId,
                  fileId,
                }),
                contentType,
              });
            },
            *apply({ fileId, contentType }, { prepared: signedUploadUrl }) {
              yield* fileRepository.insert({ id: fileId, contentType });

              return { signedUploadUrl };
            },
          }
        ),
      });
    })
  );
}
