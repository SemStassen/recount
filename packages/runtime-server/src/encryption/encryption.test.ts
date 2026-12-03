import { describe, expect, it } from "@effect/vitest";
import { Effect, Exit, Redacted } from "effect";
import { Base64 } from "effect/encoding";

import { EncryptedValue, Encryption } from "./encryption.ts";

const encryptionLayer = Encryption.layer({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

describe(Encryption, () => {
  it.effect.each([
    { description: "invalid base64", key: "not base64" },
    { description: "an empty key", key: "" },
    { description: "line breaks", key: `${"A".repeat(43)}=\n` },
    { description: "nonzero padding bits", key: `${"A".repeat(42)}B=` },
    { description: "a 16-byte key", key: Base64.encode(new Uint8Array(16)) },
    { description: "a 24-byte key", key: Base64.encode(new Uint8Array(24)) },
    { description: "a 31-byte key", key: Base64.encode(new Uint8Array(31)) },
    { description: "a 33-byte key", key: Base64.encode(new Uint8Array(33)) },
  ])("rejects $description during construction", ({ key }) =>
    Effect.gen(function* () {
      const exit = yield* Encryption.pipe(
        Effect.provide(Encryption.layer({ key: Redacted.make(key) })),
        Effect.exit
      );

      expect(Exit.isFailure(exit)).toBe(true);
      expect(String(exit)).toContain(
        "Encryption key must be canonical base64 and decode to exactly 32 bytes for AES-256-GCM."
      );
    })
  );

  it.effect(
    "round trips UTF-8 plaintext with fresh authenticated ciphertext",
    () =>
      Effect.gen(function* () {
        const encryption = yield* Encryption;

        const first = yield* encryption.encrypt("secret ✅");
        const second = yield* encryption.encrypt("secret ✅");

        expect(first.iv).not.toBe(second.iv);
        const decrypted = yield* encryption.decrypt(first);
        expect(decrypted).toBe("secret ✅");
      }).pipe(Effect.provide(encryptionLayer))
  );

  it.effect.each([
    { iv: "AAAA", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" },
    { iv: "not base64", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" },
    { iv: "AAAAAAAAAAAAAAAA", ciphertext: "AAAA" },
  ])("rejects malformed encrypted values", (value) =>
    Effect.gen(function* () {
      const encryption = yield* Encryption;

      const error = yield* encryption
        .decrypt(EncryptedValue.make(value))
        .pipe(Effect.flip);

      expect(error._tag).toBe("encryption/DecryptionError");
    }).pipe(Effect.provide(encryptionLayer))
  );

  it.effect("rejects a modified ciphertext", () =>
    Effect.gen(function* () {
      const encryption = yield* Encryption;

      const encrypted = yield* encryption.encrypt("secret");

      const ciphertext = `${
        encrypted.ciphertext.startsWith("A") ? "B" : "A"
      }${encrypted.ciphertext.slice(1)}`;

      const error = yield* encryption
        .decrypt(EncryptedValue.make({ ...encrypted, ciphertext }))
        .pipe(Effect.flip);

      expect(error._tag).toBe("encryption/DecryptionError");
    }).pipe(Effect.provide(encryptionLayer))
  );
});
