import { Effect } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";

import { createFileMutation } from "#atoms/files.ts";
import { appRuntime } from "#runtime/runtime.ts";

import { useWorkspaceAtomSet } from "./workspace-atoms.ts";

interface UploadableFile {
  readonly blob: Blob;
  readonly contentType: "image/png" | "image/webp";
}

/** Records a file, uploads it straight to storage, and resolves with its id. */
export function useUploadFile() {
  const createFile = useWorkspaceAtomSet(createFileMutation, {
    mode: "promise",
  });

  return async ({ blob, contentType }: UploadableFile) => {
    const { id, signedUploadUrl } = await createFile({ contentType });

    await appRuntime.runPromise(
      Effect.gen(function* () {
        const httpClient = yield* HttpClient.HttpClient;

        const body = new Uint8Array(
          yield* Effect.promise(async () => await blob.arrayBuffer())
        );

        yield* HttpClient.filterStatusOk(httpClient).execute(
          HttpClientRequest.put(signedUploadUrl).pipe(
            HttpClientRequest.bodyUint8Array(body, contentType)
          )
        );
      }).pipe(
        // Storage is another origin, so the request sends no credentials.
        Effect.provide(FetchHttpClient.layer)
      )
    );

    return id;
  };
}
