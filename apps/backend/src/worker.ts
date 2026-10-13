import { BetterAuthConfig, HttpOrigin } from "@recount/auth";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { HttpUrlString } from "@recount/kernel";
import { EncryptionConfig } from "@recount/runtime-server/encryption";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect, Layer, Schema } from "effect";
import { HttpPlatform, HttpRouter, HttpServerError } from "effect/http";

import { Hyperdrive } from "../../../infra/database.ts";
import { deployment } from "../../../infra/environment.ts";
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
      domain: target.clientApiDomain,
      workersDev: target.workersDev,
      compatibility: { date: "2026-10-09" },
      dev: { port: 8004, strictPort: true },
    };
  }),
  Effect.gen(function* () {
    const target = yield* deployment;
    const secret = yield* BetterAuthConfig.secretConfig;
    const encryptionConfig = yield* EncryptionConfig.config;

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

    const EncryptionConfigLayer = EncryptionConfig.layerFrom(encryptionConfig);

    // Built in the event scope, which remains alive through streamed responses.
    const HttpApplicationLayer = Layer.unwrap(
      Effect.gen(function* () {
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
        Effect.catchCause((cause) =>
          HttpServerError.causeResponse(cause).pipe(
            Effect.map(([response]) => response)
          )
        )
      ),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
