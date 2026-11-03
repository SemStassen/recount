import * as Cloudflare from "@alchemy.run/cloudflare";
import { uploadsBucket } from "@recount/deployment/storage";
import { FileStorage } from "@recount/runtime-server/file-storage";
import * as Alchemy from "alchemy";
import { Effect, Layer, Option } from "effect";

export const fileStorageR2Layer = Effect.gen(function* () {
  const bucket = yield* Cloudflare.R2.ReadBucket(uploadsBucket);
  const presignPut = yield* Cloudflare.R2.PresignPutObject(uploadsBucket);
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

          const contentType = object.httpMetadata?.contentType;

          if (contentType === undefined) {
            return yield* Effect.die(
              new Error(`Stored file ${key} has no content type.`)
            );
          }

          return Option.some({ bytes: yield* object.bytes(), contentType });
        },
        Effect.orDie,
        Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
      ),
    })
  );
});
