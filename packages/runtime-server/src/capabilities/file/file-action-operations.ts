import * as actionCommands from "@recount/domain/file/action-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { makeWorkspaceActionOperation } from "#command/workspace-action-operation";
import type { WorkspaceActionOperationsOf } from "#command/workspace-action-operation";
import { FileStorage } from "#file-storage";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

export class FileActionOperations extends Context.Service<
  FileActionOperations,
  WorkspaceActionOperationsOf<typeof actionCommands>
>()("@recount/runtime-server/file/FileActionOperations") {
  static readonly layer = Layer.effect(
    FileActionOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const fileRepository = yield* FileRepository;
      const fileStorage = yield* FileStorage;

      return FileActionOperations.of({
        "file/CreateFile": yield* makeWorkspaceActionOperation(
          actionCommands.CreateFileCommand,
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
            responseExpiresAt: ({ expiresAt }) => expiresAt,
            *apply({ fileId, contentType }, { prepared: { signedUploadUrl } }) {
              yield* fileRepository.insert({ id: fileId, contentType });

              return { signedUploadUrl };
            },
          }
        ),
      });
    })
  );
}
