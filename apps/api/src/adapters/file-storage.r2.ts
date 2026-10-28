import { FileStorage } from "@recount/runtime-server/file-storage";
import * as Alchemy from "alchemy";
import type * as Cloudflare from "alchemy/Cloudflare";
import { Effect, Layer, Option } from "effect";

export const fileStorageR2Layer = Effect.fn(function* (
  bucket: Cloudflare.R2.ReadBucketClient,
  presignPut: (
    request: Cloudflare.R2.PresignPutObjectRequest
  ) => Effect.Effect<string, Cloudflare.R2.PresignError, Alchemy.RuntimeContext>
) {
  const runtimeContext = yield* Alchemy.RuntimeContext;

  return Layer.succeed(
    FileStorage,
    FileStorage.of({
      createSignedUploadUrl: (params) =>
        presignPut({ ...params, expiresIn: 300 }).pipe(
          Effect.orDie,
          Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
        ),
      get: Effect.fn("FileStorage.get")(
        function* (key) {
          const object = yield* bucket.get(key);

          if (object === null) {
            return Option.none();
          }

          return Option.some({
            bytes: yield* object.bytes(),
            contentType:
              object.httpMetadata?.contentType ?? "application/octet-stream",
          });
        },
        Effect.orDie,
        Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
      ),
    })
  );
});
