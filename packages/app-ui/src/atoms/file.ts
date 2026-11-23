import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { AppRpcRequest } from "#runtime/app-rpc-client.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";
import { cropImage } from "#utils/crop-image.ts";
import type { ImageCrop } from "#utils/crop-image.ts";

import { workspaceHeaders } from "./workspace-rpc.ts";

interface UploadAvatarInput extends ImageCrop {
  readonly image: Blob;
}

export const uploadAvatarMutation = Effect.fn("uploadAvatarMutation")(
  function* ({ image, area, rotation }: UploadAvatarInput) {
    const currentWorkspace = yield* CurrentWorkspace;
    const appRpcRequest = yield* AppRpcRequest;
    const httpClient = yield* HttpClient.HttpClient;

    const avatar = yield* cropImage(image, {
      area,
      rotation,
      width: 256,
      height: 256,
    });

    const { id, signedUploadUrl } = yield* appRpcRequest["file/create"](
      { contentType: avatar.contentType },
      { headers: workspaceHeaders(currentWorkspace.id) }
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
  },
  Effect.provide(FetchHttpClient.layer)
);
