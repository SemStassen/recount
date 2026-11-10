import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { Atom } from "effect/reactivity";

import { cropImage } from "#lib/crop-image.ts";
import type { ImageCrop } from "#lib/crop-image.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceHeaders } from "./workspace-rpc.ts";

interface UploadAvatarInput extends ImageCrop {
  readonly image: Blob;
}

/** Crops the picked image, records it as a File, uploads it straight to storage, and returns its id. */
export const uploadAvatarMutation = Atom.family((workspaceId: WorkspaceId) =>
  AppRpcClient.runtime.fn(
    Effect.fnUntraced(function* ({ image, area, rotation }: UploadAvatarInput) {
      const appRpcClient = yield* AppRpcClient;
      const httpClient = yield* HttpClient.HttpClient;

      const avatar = yield* cropImage(image, {
        area,
        rotation,
        width: 256,
        height: 256,
      });

      const { id, signedUploadUrl } = yield* appRpcClient(
        "v1/file/create",
        { contentType: avatar.contentType },
        { headers: workspaceHeaders(workspaceId) }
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

      return id;
    }, Effect.provide(FetchHttpClient.layer))
  )
);
