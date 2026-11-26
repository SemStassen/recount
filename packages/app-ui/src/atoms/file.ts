import { CreateFileCommand } from "@recount/domain/file";
import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { isDesktopOutdatedAtom } from "#runtime/is-desktop-outdated-atom.ts";
import { cropImage } from "#utils/crop-image.ts";
import type { ImageCrop } from "#utils/crop-image.ts";

import { retryOnWorkspaceBusy } from "./rpc.ts";
import { workspaceHeaders } from "./workspace-rpc.ts";

interface UploadAvatarInput extends ImageCrop {
  readonly image: Blob;
}

export const uploadAvatarMutation = Atom.family((workspaceId: WorkspaceId) =>
  AppRpcClient.runtime.fn(
    Effect.fnUntraced(function* (
      { image, area, rotation }: UploadAvatarInput,
      get: Atom.FnContext
    ) {
      const appRpcClient = yield* AppRpcClient;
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

      const { signedUploadUrl } = yield* retryOnWorkspaceBusy(
        appRpcClient("file/CreateFile", command, {
          headers: workspaceHeaders(workspaceId),
        }),
        () => get(isDesktopOutdatedAtom)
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
