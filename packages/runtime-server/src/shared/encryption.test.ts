import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Redacted } from "effect";

import { EncryptionConfig } from "./encryption-config.ts";
import { DecryptionError, EncryptedValue, Encryption } from "./encryption.ts";

const encryptionLayer = Encryption.layer.pipe(
  Layer.provide(
    EncryptionConfig.layerFrom({
      key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
    })
  )
);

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
