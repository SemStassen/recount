import { CreateFileCommand } from "@recount/domain/file";
import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { Atom } from "effect/reactivity";

import { appAtomRuntime } from "#runtime/atom-runtime.ts";
import {
  WorkspaceCommands,
  workspaceCommandsLayer,
} from "#sync/workspace-commands.ts";
import { cropImage } from "#utils/crop-image.ts";
import type { ImageCrop } from "#utils/crop-image.ts";

interface UploadAvatarInput extends ImageCrop {
  readonly image: Blob;
}

const workspaceCommandsRuntime = appAtomRuntime(workspaceCommandsLayer);

export const uploadAvatarMutation = Atom.family((workspaceId: WorkspaceId) =>
  workspaceCommandsRuntime.fn(
    Effect.fnUntraced(function* ({ image, area, rotation }: UploadAvatarInput) {
      const workspaceCommands = yield* WorkspaceCommands;
      const httpClient = yield* HttpClient.HttpClient;

      const avatar = yield* cropImage(image, {
        area,
        rotation,
        width: 256,
        height: 256,
      });

      const command = CreateFileCommand.make({
        contentType: avatar.contentType,
      });

      const { signedUploadUrl } = yield* workspaceCommands.mutate(
        workspaceId,
        command
      );

      const arrayBuffer = yield* Effect.promise(
        async () => await avatar.blob.arrayBuffer()
      );

      const body = new Uint8Array(arrayBuffer);

      yield* HttpClient.filterStatusOk(httpClient)
        .execute(
          HttpClientRequest.put(signedUploadUrl).pipe(
            HttpClientRequest.bodyUint8Array(body, avatar.contentType)
          )
        )
        .pipe(
          // Storage CORS allows only the `content-type` header and no credentials. The app runtime sends credentials to the API, and the client adds tracing headers by default.
          Effect.provideService(FetchHttpClient.RequestInit, {
            credentials: "omit",
          }),
          Effect.provideService(HttpClient.TracerPropagationEnabled, false)
        );

      return command.fileId;
    }, Effect.provide(FetchHttpClient.layer))
  )
);
