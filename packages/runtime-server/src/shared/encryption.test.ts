import { assert, describe, it } from "@effect/vitest";
import { ConfigProvider, Effect, Layer } from "effect";

import { EncryptedValue, Encryption } from "./encryption.ts";

const encryptionLayer = Encryption.layer.pipe(
  Layer.provide(
    ConfigProvider.layer(
      ConfigProvider.fromUnknown({
        ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
      })
    )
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

const decryptExit = async (value: EncryptedValue) => {
  const exit = await Effect.runPromise(
    Effect.exit(
      Effect.gen(function* () {
        return yield* (yield* Encryption).decrypt(value);
      }).pipe(Effect.provide(encryptionLayer))
    )
  );

  return exit;
};

describe(Encryption, () => {
  it("round trips UTF-8 plaintext with fresh authenticated ciphertext", async () => {
    const first = await runEncryption((encryption) =>
      encryption.encrypt("secret ✅")
    );

    const second = await runEncryption((encryption) =>
      encryption.encrypt("secret ✅")
    );

    assert.notStrictEqual(first.iv, second.iv);
    assert.strictEqual(
      await runEncryption((encryption) => encryption.decrypt(first)),
      "secret ✅"
    );
  });

  it.each([
    { iv: "AAAA", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" },
    { iv: "not base64", ciphertext: "AAAAAAAAAAAAAAAAAAAAAA==" },
    { iv: "AAAAAAAAAAAAAAAA", ciphertext: "AAAA" },
  ])("rejects malformed encrypted values", async (value) => {
    const exit = await decryptExit(EncryptedValue.make(value));

    assert.strictEqual(exit._tag, "Failure");
  });

  it("rejects a modified ciphertext", async () => {
    const encrypted = await runEncryption((encryption) =>
      encryption.encrypt("secret")
    );

    const ciphertext = `${
      encrypted.ciphertext.startsWith("A") ? "B" : "A"
    }${encrypted.ciphertext.slice(1)}`;

    const exit = await decryptExit(
      EncryptedValue.make({ ...encrypted, ciphertext })
    );

    assert.strictEqual(exit._tag, "Failure");
  });
});
