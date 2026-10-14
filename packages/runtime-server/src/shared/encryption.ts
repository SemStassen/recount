import { Context, Effect, Layer, Redacted, Result, Schema } from "effect";
import { Base64 } from "effect/encoding";

const encoder = new TextEncoder();

const decoder = new TextDecoder("utf-8", { fatal: true });

const AES_GCM_IV_LENGTH = 12;

const AES_GCM_TAG_LENGTH = 16;

/** An opaque authenticated ciphertext envelope. */
export const EncryptedValue = Schema.Struct({
  iv: Schema.String,
  ciphertext: Schema.String,
}).pipe(Schema.brand("EncryptedValue"));

export type EncryptedValue = typeof EncryptedValue.Type;

export class DecryptionError extends Schema.TaggedError<DecryptionError>()(
  "DecryptionError",
  {
    cause: Schema.Unknown,
  }
) {}

interface EncryptionShape {
  readonly encrypt: (value: string) => Effect.Effect<EncryptedValue>;

  readonly decrypt: (
    value: EncryptedValue
  ) => Effect.Effect<string, DecryptionError>;
}

const encryptionKeySchema = Schema.String.check(
  // The built-in codec accepts line breaks and nonzero padding bits.
  Schema.makeFilter(
    (value) =>
      Result.match(Base64.decode(value), {
        onFailure: () => false,
        onSuccess: (bytes) => Base64.encode(bytes) === value,
      }),
    { expected: "canonical base64" }
  )
)
  .pipe(Schema.decodeTo(Schema.Uint8ArrayFromBase64))
  .check(
    Schema.isBetweenLength(32, 32, {
      expected: "exactly 32 bytes for AES-256-GCM",
    })
  );

const EncryptionOptions = Schema.Struct({
  key: Schema.Redacted(encryptionKeySchema),
});

export type EncryptionOptions = typeof EncryptionOptions.Encoded;

export class Encryption extends Context.Service<Encryption, EncryptionShape>()(
  "@recount/runtime-server/Encryption"
) {
  static readonly layerFrom = (options: EncryptionOptions) =>
    Layer.effect(
      Encryption,
      Effect.gen(function* () {
        const config = yield* Schema.decodeEffect(EncryptionOptions)(options);
        const keyBytes = Redacted.value(config.key);

        const key = yield* Effect.tryPromise(
          async () =>
            await crypto.subtle.importKey(
              "raw",
              Uint8Array.from(keyBytes),
              { name: "AES-GCM" },
              false,
              ["encrypt", "decrypt"]
            )
        );

        return Encryption.of({
          encrypt: (value) =>
            Effect.promise(async () => {
              const iv = crypto.getRandomValues(
                new Uint8Array(AES_GCM_IV_LENGTH)
              );

              const ciphertext = await crypto.subtle.encrypt(
                {
                  name: "AES-GCM",
                  iv,
                  tagLength: AES_GCM_TAG_LENGTH * 8,
                },
                key,
                encoder.encode(value)
              );

              return EncryptedValue.make({
                iv: Base64.encode(iv),
                ciphertext: Base64.encode(new Uint8Array(ciphertext)),
              });
            }),

          decrypt: Effect.fn("Encryption.decrypt")(function* (value) {
            const { iv, ciphertext } = yield* Effect.fromResult(
              Result.all({
                iv: Base64.decode(value.iv),
                ciphertext: Base64.decode(value.ciphertext),
              })
            ).pipe(
              Effect.mapError(
                () =>
                  new DecryptionError({
                    cause: "Value must be canonical base64.",
                  })
              )
            );

            if (
              Base64.encode(iv) !== value.iv ||
              Base64.encode(ciphertext) !== value.ciphertext
            ) {
              return yield* new DecryptionError({
                cause: "Value must be canonical base64.",
              });
            }

            if (iv.byteLength !== AES_GCM_IV_LENGTH) {
              return yield* new DecryptionError({
                cause: "Encrypted value has an invalid AES-GCM IV.",
              });
            }

            if (ciphertext.byteLength < AES_GCM_TAG_LENGTH) {
              return yield* new DecryptionError({
                cause:
                  "Encrypted value is shorter than its AES-GCM authentication tag.",
              });
            }

            return yield* Effect.tryPromise({
              try: async () => {
                const plaintext = await crypto.subtle.decrypt(
                  {
                    name: "AES-GCM",
                    iv: Uint8Array.from(iv),
                    tagLength: AES_GCM_TAG_LENGTH * 8,
                  },
                  key,
                  Uint8Array.from(ciphertext)
                );

                return decoder.decode(plaintext);
              },
              catch: (cause) => new DecryptionError({ cause }),
            });
          }),
        });
      }).pipe(
        Effect.catchTags({
          // Never retain configuration validation errors that might contain key material.
          SchemaError: () =>
            Effect.die(
              new Error(
                "Encryption key must be canonical base64 and decode to exactly 32 bytes for AES-256-GCM."
              )
            ),
          UnknownError: () =>
            Effect.die(new Error("Failed to import encryption key.")),
        })
      )
    );
}
