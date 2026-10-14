import { describe, expect, it } from "@effect/vitest";
import { Effect, Redacted } from "effect";
import { Base64 } from "effect/encoding";

import { DecryptionError, EncryptedValue, Encryption } from "./encryption.ts";

const encryptionLayer = Encryption.layerFrom({
  key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
});

const runEncryption = async <A, E>(
  use: (encryption: typeof Encryption.Service) => Effect.Effect<A, E>
): Promise<A> => {
  const result = await Effect.runPromise(
    Effect.gen(function* () {
      return yield* use(yield* Encryption);
    }).pipe(Effect.provide(encryptionLayer))
  );

  return result;
};

const decryptFailure = async (value: EncryptedValue) =>
  await runEncryption((encryption) =>
    encryption.decrypt(value).pipe(Effect.flip)
  );

describe(Encryption, () => {
  it.each([
    { description: "invalid base64", key: "not base64" },
    { description: "an empty key", key: "" },
    { description: "line breaks", key: `${"A".repeat(43)}=\n` },
    { description: "nonzero padding bits", key: `${"A".repeat(42)}B=` },
    { description: "a 16-byte key", key: Base64.encode(new Uint8Array(16)) },
    { description: "a 24-byte key", key: Base64.encode(new Uint8Array(24)) },
    { description: "a 31-byte key", key: Base64.encode(new Uint8Array(31)) },
    { description: "a 33-byte key", key: Base64.encode(new Uint8Array(33)) },
  ])("rejects $description during construction", async ({ key }) => {
    const construction = Encryption.pipe(
      Effect.provide(Encryption.layerFrom({ key: Redacted.make(key) }))
    );

    await expect(Effect.runPromise(construction)).rejects.toThrow(
      "Encryption key must be canonical base64 and decode to exactly 32 bytes for AES-256-GCM."
    );
  });

  it("round trips UTF-8 plaintext with fresh authenticated ciphertext", async () => {
    const first = await runEncryption((encryption) =>
      encryption.encrypt("secret ✅")
    );

    const second = await runEncryption((encryption) =>
      encryption.encrypt("secret ✅")
    );

    expect(first.iv).not.toBe(second.iv);
    await expect(
      runEncryption((encryption) => encryption.decrypt(first))
    ).resolves.toBe("secret ✅");
  });

  it.each([
    { iv: "AAAA", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" },
    { iv: "not base64", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" },
    { iv: "AAAAAAAAAAAAAAAA", ciphertext: "AAAA" },
  ])("rejects malformed encrypted values", async (value) => {
    const error = await decryptFailure(EncryptedValue.make(value));

    expect(error).toBeInstanceOf(DecryptionError);
  });

  it("rejects a modified ciphertext", async () => {
    const encrypted = await runEncryption((encryption) =>
      encryption.encrypt("secret")
    );

    const ciphertext = `${
      encrypted.ciphertext.startsWith("A") ? "B" : "A"
    }${encrypted.ciphertext.slice(1)}`;

    const error = await decryptFailure(
      EncryptedValue.make({ ...encrypted, ciphertext })
    );

    expect(error).toBeInstanceOf(DecryptionError);
  });
});
