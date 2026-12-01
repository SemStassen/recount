import { CreateFileCommand } from "@recount/domain/file";
import type { WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { Atom } from "effect/reactivity";

import { CommandClient } from "#command/command-client.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";
import { cropImage } from "#utils/crop-image.ts";
import type { ImageCrop } from "#utils/crop-image.ts";

interface CreateAvatarFileInput extends ImageCrop {
  readonly image: Blob;
}

export const createAvatarFileMutation = Atom.family(
  (workspaceId: WorkspaceId) =>
    appAtomRuntime.fn(
      Effect.fnUntraced(function* ({
        image,
        area,
        rotation,
      }: CreateAvatarFileInput) {
        const commandClient = yield* CommandClient;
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

        const { signedUploadUrl } = yield* commandClient.mutate(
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
