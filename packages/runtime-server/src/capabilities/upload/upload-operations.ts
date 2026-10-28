import { generateUuid, WorkspaceActor } from "@recount/kernel";
import { Context, Effect, Layer } from "effect";

import { FileStorage } from "../../file-storage/file-storage.ts";
import type { CreateUploadCommand } from "./commands.ts";

interface UploadOperationsShape {
  readonly create: (
    command: CreateUploadCommand
  ) => Effect.Effect<{ key: string; uploadUrl: string }>;
}

export class UploadOperations extends Context.Service<
  UploadOperations,
  UploadOperationsShape
>()("@recount/runtime-server/UploadOperations") {
  static readonly layer = Layer.effect(
    UploadOperations,
    Effect.gen(function* () {
      const actor = yield* WorkspaceActor;
      const fileStorage = yield* FileStorage;

      return UploadOperations.of({
        create: Effect.fn("UploadOperations.create")(function* ({
          contentType,
        }) {
          // A new key for each upload lets clients cache files forever.
          const key = `${actor.workspaceId}/${generateUuid()}`;

          const uploadUrl = yield* fileStorage.createUploadUrl({
            key,
            contentType,
          });

          return { key, uploadUrl };
        }),
      });
    })
  );
}
