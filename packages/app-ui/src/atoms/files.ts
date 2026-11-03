import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { Atom } from "effect/reactivity";
import type { Area } from "react-easy-crop";

import { cropImage } from "#lib/crop-image.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceHeaders } from "./workspace-rpc.ts";

interface UploadAvatarInput {
  readonly image: Blob;
  readonly area: Area;
  readonly rotation: number;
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

      const body = new Uint8Array(
        yield* Effect.promise(async () => await avatar.blob.arrayBuffer())
      );

      yield* HttpClient.filterStatusOk(httpClient)
        .execute(
          HttpClientRequest.put(signedUploadUrl).pipe(
            HttpClientRequest.bodyUint8Array(body, avatar.contentType)
          )
        )
        .pipe(
          // The app runtime sends credentials to the API. Storage allows any origin, which browsers reject for credentialed requests.
          Effect.provideService(FetchHttpClient.RequestInit, {
            credentials: "omit",
          })
        );

      return id;
    }, Effect.provide(FetchHttpClient.layer))
  )
);
