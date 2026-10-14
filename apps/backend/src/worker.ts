import { Buffer } from "node:buffer";

import { BetterAuthConfig, HttpOrigin } from "@recount/auth";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { HttpUrlString } from "@recount/kernel";
import { EncryptionConfig } from "@recount/runtime-server/encryption";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import { Config, Effect, Layer, Match, Redacted, Schema } from "effect";
import {
  HttpPlatform,
  HttpRouter,
  HttpServerError,
  HttpServerResponse,
} from "effect/http";

import { deployment, workerNames } from "../../../infra/config.ts";
import { Hyperdrive } from "../../../infra/database.ts";
import { productionSecrets } from "../../../infra/production-secrets.ts";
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

    const env = yield* Match.value(target.stage).pipe(
      Match.when("preview", () =>
        Effect.gen(function* () {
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
        })
      ),
      Match.when("production", () => productionSecrets.pipe(Effect.orDie)),
      Match.when("local", () =>
        Effect.succeed({
          BETTER_AUTH_SECRET: Config.Redacted("BETTER_AUTH_SECRET"),
          ENCRYPTION_KEY: Config.Redacted("ENCRYPTION_KEY"),
        })
      ),
      Match.exhaustive
    );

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

    const commit = yield* Config.String("DEPLOYMENT_SHA").pipe(
      Config.withDefault("local")
    );

    // Props explicitly bind these values. Read them in the event scope,
    // alongside the database and services that consume them.
    const applicationSecrets = Effect.all(
      {
        secret: BetterAuthConfig.secretConfig,
        encryptionConfig: EncryptionConfig.config,
      },
      { concurrency: 2 }
    ).pipe(Effect.orDie);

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
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
