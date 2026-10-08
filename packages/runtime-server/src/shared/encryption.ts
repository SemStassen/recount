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

const decodeBase64 = (value: string): Uint8Array<ArrayBuffer> => {
  const decoded = Base64.decode(value);

  if (Result.isFailure(decoded) || Base64.encode(decoded.success) !== value) {
    throw new Error("Value must be canonical base64.");
  }

  return Uint8Array.from(decoded.success);
};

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

      const keyBytes = yield* Effect.try({
        try: () => decodeBase64(Redacted.value(configuredKey)),
        catch: (cause) =>
          new Error("ENCRYPTION_KEY must be canonical base64.", { cause }),
      }).pipe(Effect.orDie);

      if (keyBytes.byteLength !== 32) {
        return yield* Effect.die(
          new Error(
            "ENCRYPTION_KEY must decode to exactly 32 bytes for AES-256-GCM."
          )
        );
      }

      const key = yield* Effect.tryPromise({
        try: async () =>
          await crypto.subtle.importKey(
            "raw",
            keyBytes,
            { name: "AES-GCM" },
            false,
            ["encrypt", "decrypt"]
          ),
        catch: (cause) =>
          new Error("Failed to import ENCRYPTION_KEY.", { cause }),
      }).pipe(Effect.orDie);

      return Encryption.of({
        encrypt: (value) =>
          Effect.tryPromise({
            try: async () => {
              const iv = new Uint8Array(new ArrayBuffer(AES_GCM_IV_LENGTH));
              crypto.getRandomValues(iv);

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

        decrypt: (value) =>
          Effect.tryPromise({
            try: async () => {
              const iv = decodeBase64(value.iv);
              const ciphertext = decodeBase64(value.ciphertext);

              if (iv.byteLength !== AES_GCM_IV_LENGTH) {
                throw new Error("Encrypted value has an invalid AES-GCM IV.");
              }

              if (ciphertext.byteLength < AES_GCM_TAG_LENGTH) {
                throw new Error(
                  "Encrypted value is shorter than its AES-GCM authentication tag."
                );
              }

              const plaintext = await crypto.subtle.decrypt(
                {
                  name: "AES-GCM",
                  iv,
                  tagLength: AES_GCM_TAG_LENGTH * 8,
                },
                key,
                ciphertext
              );

              return decoder.decode(plaintext);
            },
            catch: (cause) => new DecryptionError({ cause }),
          }),
      });
    })
  );
}
