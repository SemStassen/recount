import type * as Cloudflare from "@alchemy.run/cloudflare";
import { FileStorage } from "@recount/runtime-server/ports";
import { DateTime, Effect, Layer, Option, Schema } from "effect";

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
          const signedUploadUrl = yield* presignPut({
            ...params,
            expiresIn: uploadUrlLifetimeSeconds,
          });

          const signatureDate = new URL(signedUploadUrl).searchParams.get(
            "X-Amz-Date"
          );

          const signedAt = yield* Schema.decodeUnknownEffect(
            Schema.DateTimeUtcFromString
          )(
            signatureDate?.replace(
              /^(?<year>\d{4})(?<month>\d{2})(?<day>\d{2})T(?<hour>\d{2})(?<minute>\d{2})(?<second>\d{2})Z$/u,
              "$<year>-$<month>-$<day>T$<hour>:$<minute>:$<second>Z"
            )
          );

          return {
            signedUploadUrl,
            expiresAt: DateTime.add(signedAt, {
              seconds: uploadUrlLifetimeSeconds,
            }),
          };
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
