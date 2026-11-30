import type * as Cloudflare from "@alchemy.run/cloudflare";
import { FileStorage } from "@recount/runtime-server/ports";
import { DateTime, Effect, Layer, Option } from "effect";

type R2BucketBinding = Effect.Success<Cloudflare.R2.ReadBucketClient["raw"]>;

const uploadUrlLifetimeSeconds = 300;

export const fileStorageR2Layer = (
  bucket: R2BucketBinding,
  presignPut: (
    request: Cloudflare.R2.PresignPutObjectRequest
  ) => Effect.Effect<string, Cloudflare.R2.PresignError>
) =>
  Layer.succeed(
    FileStorage,
    FileStorage.of({
      createSignedUploadUrl: Effect.fn("FileStorage.createSignedUploadUrl")(
        function* (params) {
          // Read before signing, so the stored response expires no later than the URL.
          const expiresAt = DateTime.add(yield* DateTime.now, {
            seconds: uploadUrlLifetimeSeconds,
          });

          const signedUploadUrl = yield* presignPut({
            ...params,
            expiresIn: uploadUrlLifetimeSeconds,
          });

          return { signedUploadUrl, expiresAt };
        },
        Effect.orDie
      ),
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
