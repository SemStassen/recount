import {
  Config,
  Context,
  Effect,
  Layer,
  Redacted,
  Result,
  Schema,
} from "effect";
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

export class EncryptionError extends Schema.TaggedError<EncryptionError>()(
  "EncryptionError",
  {
    cause: Schema.Unknown,
  }
) {}

export class DecryptionError extends Schema.TaggedError<DecryptionError>()(
  "DecryptionError",
  {
    cause: Schema.Unknown,
  }
) {}

interface EncryptionShape {
  readonly encrypt: (
    value: string
  ) => Effect.Effect<EncryptedValue, EncryptionError>;

  readonly decrypt: (
    value: EncryptedValue
  ) => Effect.Effect<string, DecryptionError>;
}

export class Encryption extends Context.Service<Encryption, EncryptionShape>()(
  "@recount/runtime-server/Encryption"
) {
  static readonly layer = Layer.effect(
    Encryption,
    Effect.gen(function* () {
      const configuredKey = yield* Config.schema(
        Schema.Redacted(Schema.NonEmptyString),
        "ENCRYPTION_KEY"
      );

      const keyBytes = yield* Effect.fromResult(
        Base64.decode(Redacted.value(configuredKey))
      );

      if (Base64.encode(keyBytes) !== Redacted.value(configuredKey)) {
        return yield* Effect.die("ENCRYPTION_KEY must be canonical base64.");
      }

      if (keyBytes.byteLength !== 32) {
        return yield* Effect.die(
          "ENCRYPTION_KEY must decode to exactly 32 bytes for AES-256-GCM."
        );
      }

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
          Effect.tryPromise({
            try: async () => {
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
            },
            catch: (cause) => new EncryptionError({ cause }),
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
        ConfigError: () =>
          Effect.die("ENCRYPTION_KEY must be provided and non-empty."),
        // EncodingError includes its input; never retain the configured secret key.
        EncodingError: () =>
          Effect.die("ENCRYPTION_KEY must be canonical base64."),
        UnknownError: () => Effect.die("Failed to import ENCRYPTION_KEY."),
      })
    )
  );
}
