import { Config, Effect, Redacted } from "effect";
import { Base64 } from "effect/encoding";

// Validate before provisioning Worker bindings, without including secret input
// in schema or encoding errors. Local and preview secrets have separate owners.
export const productionSecrets = Effect.gen(function* () {
  const secrets = yield* Config.all({
    BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),
    ENCRYPTION_KEY: Config.Redacted("ENCRYPTION_KEY"),
  });

  if (
    new TextEncoder().encode(Redacted.value(secrets.BETTER_AUTH_SECRET))
      .length < 32
  ) {
    return yield* Effect.die(
      new Error(
        "BETTER_AUTH_SECRET must contain at least 32 bytes. Generate a random secret for a new installation; preserve existing keys for redeployments."
      )
    );
  }

  const key = Redacted.value(secrets.ENCRYPTION_KEY);

  const bytes = yield* Effect.fromResult(Base64.decode(key)).pipe(
    Effect.catch(() =>
      Effect.die(
        new Error(
          "ENCRYPTION_KEY must be canonical base64 encoding of exactly 32 bytes."
        )
      )
    )
  );

  if (bytes.length !== 32 || Base64.encode(bytes) !== key) {
    return yield* Effect.die(
      new Error(
        "ENCRYPTION_KEY must be canonical base64 encoding of exactly 32 bytes."
      )
    );
  }

  return secrets;
});
