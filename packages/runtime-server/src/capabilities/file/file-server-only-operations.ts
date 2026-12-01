import * as serverOnlyCommands from "@recount/domain/file/server-only-commands";
import { WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { makeWorkspaceServerOnlyOperation } from "#command/workspace-server-only-operation";
import type { WorkspaceServerOnlyOperationsOf } from "#command/workspace-server-only-operation";
import { FileStorage } from "#file-storage";

import { FileRepository } from "./file-repository.ts";
import { fileKey } from "./file.ts";

export class FileServerOnlyOperations extends Context.Service<
  FileServerOnlyOperations,
  WorkspaceServerOnlyOperationsOf<typeof serverOnlyCommands>
>()("@recount/runtime-server/file/FileServerOnlyOperations") {
  static readonly layer = Layer.effect(
    FileServerOnlyOperations,
    Effect.gen(function* () {
      const workspaceActor = yield* WorkspaceActor;
      const fileRepository = yield* FileRepository;
      const fileStorage = yield* FileStorage;

      return FileServerOnlyOperations.of({
        "file/CreateFile": yield* makeWorkspaceServerOnlyOperation(
          serverOnlyCommands.CreateFileCommand,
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
