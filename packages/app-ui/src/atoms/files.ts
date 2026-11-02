import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { Atom } from "effect/reactivity";
import type { Area } from "react-easy-crop";

import { makeAvatarImage } from "#lib/avatar-image.ts";
import { AppRpcClient } from "#runtime/rpc-client.ts";

import { workspaceHeaders } from "./workspace-rpc.ts";

interface UploadAvatarInput {
  readonly image: Blob;
  readonly area: Area;
}

/** Crops the picked image, records it as a File, uploads it straight to storage, and returns its id. */
export const uploadAvatarMutation = Atom.family((workspaceId: WorkspaceId) =>
  AppRpcClient.runtime.fn(
    Effect.fnUntraced(
      function* ({ image, area }: UploadAvatarInput) {
        const appRpcClient = yield* AppRpcClient;
        const httpClient = yield* HttpClient.HttpClient;

        const avatar = yield* makeAvatarImage(image, area);

        const { id, signedUploadUrl } = yield* appRpcClient(
          "v1/file/create",
          { contentType: avatar.contentType },
          { headers: workspaceHeaders(workspaceId) }
        );

        const body = new Uint8Array(
          yield* Effect.promise(async () => await avatar.blob.arrayBuffer())
        );

        yield* HttpClient.filterStatusOk(httpClient).execute(
          HttpClientRequest.put(signedUploadUrl).pipe(
            HttpClientRequest.bodyUint8Array(body, avatar.contentType)
          )
        );

        return id;
      },
      // Storage is another origin, so the upload sends no credentials.
      Effect.provide(FetchHttpClient.layer)
    )
  )
);
