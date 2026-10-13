import { BetterAuthConfig, HttpOrigin } from "@recount/auth";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { HttpUrlString } from "@recount/kernel";
import { EncryptionConfig } from "@recount/runtime-server/encryption";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Layer, Schema } from "effect";
import {
  HttpPlatform,
  HttpRouter,
  HttpServerError,
  HttpServerResponse,
} from "effect/http";

import { applicationSecretReferences } from "../../../infra/application-secrets.ts";
import { Hyperdrive } from "../../../infra/database.ts";
import { deployment, workerNames } from "../../../infra/environment.ts";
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

    return {
      main: import.meta.url,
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

    const commit = yield* Config.String("DEPLOYMENT_SHA").pipe(
      Config.withDefault("local")
    );

    // Discover bindings at initialization; fetch secret values in each event.
    const readSecrets =
      target.stage === "local"
        ? Effect.all(
            {
              secret: BetterAuthConfig.secretConfig,
              encryptionConfig: EncryptionConfig.config,
            },
            { concurrency: "unbounded" }
          ).pipe(Effect.map((values) => ({ read: Effect.succeed(values) })))
        : Effect.gen(function* () {
            const references = yield* applicationSecretReferences(target.stage);

            const auth = yield* Cloudflare.SecretsStore.ReadSecret(
              references.auth
            );

            const encryption = yield* Cloudflare.SecretsStore.ReadSecret(
              references.encryption
            );

            return {
              read: Effect.all(
                {
                  secret: auth,
                  encryptionConfig: encryption.pipe(
                    Effect.map((key) => ({ key }))
                  ),
                },
                { concurrency: 2 }
              ).pipe(Effect.orDie),
            };
          });

    const { read: applicationSecrets } = yield* readSecrets;

    const trustedOrigins =
      target.stage === "local"
        ? yield* BetterAuthConfig.trustedOriginsConfig
        : [
            yield* Schema.decodeEffect(HttpOrigin)(target.webOrigin).pipe(
              Effect.orDie
            ),
          ];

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
        Effect.map(HttpServerResponse.setHeader("X-Recount-Commit", commit)),
        Effect.catchCause((cause) =>
          HttpServerError.causeResponse(cause).pipe(
            Effect.map(([response]) => response)
          )
        )
      ),
    };
  }).pipe(
    Effect.provide(
      Layer.merge(
        Cloudflare.Hyperdrive.ConnectBinding,
        Cloudflare.SecretsStore.ReadSecretBinding
      )
    )
  )
);
