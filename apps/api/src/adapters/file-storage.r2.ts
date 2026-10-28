import { FileStorage } from "@recount/runtime-server/file-storage";
import * as Alchemy from "alchemy";
import type * as Cloudflare from "alchemy/Cloudflare";
import { Effect, Layer, Option } from "effect";

export const fileStorageR2Layer = Effect.fn(function* (
  bucket: Cloudflare.R2.ReadWriteBucketClient
) {
  const runtimeContext = yield* Alchemy.RuntimeContext;

  return Layer.succeed(
    FileStorage,
    FileStorage.of({
      put: (key, file) =>
        bucket
          .put(key, file.bytes, {
            httpMetadata: { contentType: file.contentType },
          })
          .pipe(
            Effect.asVoid,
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
      delete: (key) =>
        bucket
          .delete(key)
          .pipe(
            Effect.orDie,
            Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
          ),
    })
  );
});
