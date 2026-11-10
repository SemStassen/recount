import type * as Cloudflare from "@alchemy.run/cloudflare";
import { FileStorage } from "@recount/runtime-server/file-storage";
import { Effect, Layer, Option } from "effect";

type R2BucketBinding = Effect.Success<Cloudflare.R2.ReadBucketClient["raw"]>;

export const fileStorageR2Layer = (
  bucket: R2BucketBinding,
  presignPut: (
    request: Cloudflare.R2.PresignPutObjectRequest
  ) => Effect.Effect<string, Cloudflare.R2.PresignError>
) =>
  Layer.succeed(
    FileStorage,
    FileStorage.of({
      createSignedUploadUrl: (params) =>
        presignPut({ ...params, expiresIn: 300 }).pipe(Effect.orDie),
      get: Effect.fn("FileStorage.get")(function* (key) {
        const object = yield* Effect.promise(async () => await bucket.get(key));

        if (object === null) {
          return Option.none();
        }

        const contentType = object.httpMetadata?.contentType;

        if (contentType === undefined) {
          return yield* Effect.die(
            new Error(`Stored file ${key} has no content type.`)
          );
        }

        return Option.some({
          bytes: yield* Effect.promise(async () => await object.bytes()),
          contentType,
        });
      }),
    })
  );
