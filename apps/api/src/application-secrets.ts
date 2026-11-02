import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import { Config, Effect, Redacted } from "effect";

const secretNames = {
  authSecret: "BETTER_AUTH_SECRET",
  encryptionKey: "ENCRYPTION_KEY",
};

type ApplicationSecrets = Record<keyof typeof secretNames, Redacted.Redacted>;

type ReadApplicationSecrets = Effect.Effect<
  ApplicationSecrets,
  never,
  Alchemy.RuntimeContext | Cloudflare.WorkerEnvironment
>;

export const applicationSecrets = Effect.gen(function* () {
  if (yield* Alchemy.ALCHEMY_DEV) {
    const values = yield* Config.all({
      authSecret: Config.Redacted(secretNames.authSecret),
      encryptionKey: Config.Redacted(secretNames.encryptionKey),
    });

    const read: ReadApplicationSecrets = Effect.succeed(values);

    // oxlint-disable-next-line effecttsgo/return-effect-in-gen -- Construction returns a deferred invocation-scoped reader.
    return read;
  }

  if (globalThis.__ALCHEMY_RUNTIME__ !== true) {
    const worker = yield* Cloudflare.Worker;

    const store = yield* Cloudflare.SecretsStore.Store(
      "production-secrets-store"
    );

    yield* worker.bind`production-secrets ${store}`({
      bindings: Object.entries(secretNames).map(([name, secretName]) => ({
        type: "secrets_store_secret" as const,
        name,
        secretName,
        storeId: store.storeId,
      })),
    });
  }

  const read: ReadApplicationSecrets = Effect.gen(function* () {
    // SAFETY: Cloudflare supplies the native bindings declared above.
    const env = (yield* Cloudflare.WorkerEnvironment) as Record<
      keyof typeof secretNames,
      Effect.Success<Cloudflare.SecretsStore.ReadSecretClient["raw"]>
    >;

    return yield* Effect.promise(async () => {
      const [authSecret, encryptionKey] = await Promise.all([
        env.authSecret.get(),
        env.encryptionKey.get(),
      ]);

      return {
        authSecret: Redacted.make(authSecret),
        encryptionKey: Redacted.make(encryptionKey),
      };
    });
  });

  // oxlint-disable-next-line effecttsgo/return-effect-in-gen -- Production secret reads must not run during construction.
  return read;
}).pipe(Effect.orDie);
