import { Buffer } from "node:buffer";

import { BetterAuthConfig, HttpOrigin } from "@recount/auth";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { HttpUrlString } from "@recount/kernel";
import { EncryptionConfig } from "@recount/runtime-server/encryption";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import {
  Config,
  ConfigProvider,
  Effect,
  Layer,
  Redacted,
  Schema,
} from "effect";
import { HttpPlatform, HttpRouter, HttpServerError } from "effect/http";

import { Hyperdrive } from "../../../deployment/database.ts";
import {
  deployment,
  previewWebOrigin,
  workerNames,
} from "../../../deployment/stage.ts";
import { BackendWorker } from "../deployment.ts";
import { BackendLayer } from "./composition.ts";

const HttpPlatformLayer = Layer.succeed(HttpPlatform.HttpPlatform, {
  platform: "web",
  compression: {
    algorithms: new Set<HttpPlatform.CompressionAlgorithm>(),
    compressResponse: (response) => Effect.succeed(response),
  },
  fileResponse: () =>
    Effect.die(new Error("HttpPlatform.fileResponse is not supported")),
  fileWebResponse: () =>
    Effect.die(new Error("HttpPlatform.fileWebResponse is not supported")),
});

export default BackendWorker.make(
  Effect.gen(function* () {
    const target = yield* deployment;

    const env = yield* Effect.gen(function* () {
      if (target.stage === "production") {
        return {};
      }

      if (target.stage === "preview") {
        const auth = yield* Alchemy.Random("auth-secret-source", {
          bytes: 48,
        });

        const encryption = yield* Alchemy.Random("encryption-key-source", {
          bytes: 32,
        });

        return {
          BETTER_AUTH_SECRET: auth.text,
          ENCRYPTION_KEY: encryption.text.pipe(
            Output.map((hex) =>
              Redacted.make(
                Buffer.from(Redacted.value(hex), "hex").toString("base64")
              )
            )
          ),
        };
      }

      return {
        BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),
        ENCRYPTION_KEY: Config.Redacted("ENCRYPTION_KEY"),
      };
    });

    return {
      main: import.meta.url,
      env,
      ...(target.stage === "preview"
        ? { preview: { of: workerNames.api, name: target.alchemyStage } }
        : {
            name: workerNames.api,
            domain: target.clientApiDomain,
            workersDev: target.workersDev,
          }),
      compatibility: { date: "2026-10-09" },
      dev: { port: 8004, strictPort: true },
    };
  }),
  Effect.gen(function* () {
    const target = yield* deployment;

    if (
      target.stage === "production" &&
      globalThis.__ALCHEMY_RUNTIME__ !== true
    ) {
      const worker = yield* Cloudflare.Worker;

      const store = yield* Cloudflare.SecretsStore.Store(
        "production-secrets-store"
      );

      yield* worker.bind`production-secrets ${store}`({
        bindings: ["BETTER_AUTH_SECRET", "ENCRYPTION_KEY"].map((name) => ({
          type: "secrets_store_secret" as const,
          name,
          secretName: name,
          storeId: store.storeId,
        })),
      });
    }

    // Read Secrets Store in the event scope; retain consumer-owned validation.
    const applicationSecrets = Effect.gen(function* () {
      const config = Effect.all(
        {
          secret: BetterAuthConfig.secretConfig,
          encryptionConfig: EncryptionConfig.config,
        },
        { concurrency: 2 }
      );

      if (target.stage !== "production") {
        return yield* config;
      }

      // SAFETY: production declares both names above as native Secrets Store bindings.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Alchemy's WorkerEnvironment is untyped; Cloudflare supplies the declared binding objects.
      const env = (yield* Cloudflare.WorkerEnvironment) as Record<
        "BETTER_AUTH_SECRET" | "ENCRYPTION_KEY",
        Effect.Success<Cloudflare.SecretsStore.ReadSecretClient["raw"]>
      >;

      const values = yield* Effect.promise(async () => ({
        BETTER_AUTH_SECRET: await env.BETTER_AUTH_SECRET.get(),
        ENCRYPTION_KEY: await env.ENCRYPTION_KEY.get(),
      }));

      return yield* config.pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnvRecord(values)
        )
      );
    }).pipe(Effect.orDie);

    const localTrustedOrigins =
      target.stage === "local"
        ? yield* BetterAuthConfig.trustedOriginsConfig
        : undefined;

    const workerUrl = yield* Cloudflare.Worker.URL;
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(Hyperdrive);

    // Built in the event scope, which remains alive through streamed responses.
    const HttpApplicationLayer = Layer.unwrap(
      Effect.gen(function* () {
        const { secret, encryptionConfig } = yield* applicationSecrets;

        const EncryptionConfigLayer =
          EncryptionConfig.layerFrom(encryptionConfig);

        const connectionString = yield* hyperdrive.connectionString;
        const url = yield* Schema.decodeEffect(HttpUrlString)(yield* workerUrl);

        const trustedOrigins = localTrustedOrigins ?? [
          yield* Schema.decodeEffect(HttpOrigin)(
            target.stage === "production"
              ? target.webOrigin
              : previewWebOrigin(target.alchemyStage, url)
          ).pipe(Effect.orDie),
        ];

        const DatabaseLayer = Layer.merge(
          Database.layer({ connectionString }),
          PgPool.layer({ connectionString })
        );

        const DatabaseServicesLayer = DatabaseTransactionLayer.pipe(
          Layer.provideMerge(DatabaseLayer)
        );

        const InfrastructureLayer = Layer.mergeAll(
          DatabaseServicesLayer,
          HttpPlatformLayer,
          EncryptionConfigLayer,
          BetterAuthConfig.layerFrom({ secret, url, trustedOrigins })
        );

        return BackendLayer.pipe(Layer.provide(InfrastructureLayer));
      })
    );

    return {
      fetch: HttpRouter.toHttpEffect(HttpApplicationLayer).pipe(
        Effect.flatten,
        Effect.catchCause((cause) =>
          HttpServerError.causeResponse(cause).pipe(
            Effect.map(([response]) => response)
          )
        )
      ),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
