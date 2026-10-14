import { BetterAuth } from "@recount/auth";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { Encryption } from "@recount/runtime-server/encryption";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer, Schema } from "effect";
import { HttpRouter, HttpServerError } from "effect/http";

import { DatabaseConnection } from "../../../deployment/database.ts";
import {
  productionClientApiDomain,
  productionWebDomain,
} from "../../../deployment/deployment.ts";
import { ClientApiWorker } from "../deployment.ts";
import { applicationSecrets } from "./application-secrets.ts";
import { backendLayer } from "./composition.ts";

export default ClientApiWorker.make(
  Effect.gen(function* () {
    const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

    return {
      main: import.meta.url,
      name: "recount-client-api",
      domain: isLocalDevelopment ? null : productionClientApiDomain,
      workersDev: isLocalDevelopment
        ? true
        : { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      dev: { port: 8004, strictPort: true },
    };
  }),
  Effect.gen(function* () {
    const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

    const secrets = yield* applicationSecrets;

    const trustedOrigins = isLocalDevelopment
      ? yield* Config.Array(Schema.String, "TRUSTED_ORIGINS")
      : [`https://${productionWebDomain}`];

    const workerUrl = yield* Cloudflare.Worker.URL;

    const databaseConnection =
      yield* Cloudflare.Hyperdrive.Connect(DatabaseConnection);

    // Built in the event scope, which remains alive through streamed responses.
    const HttpApplicationLayer = Layer.unwrap(
      Effect.gen(function* () {
        const { authSecret, encryptionKey } = yield* secrets.read;

        const connectionString = yield* databaseConnection.connectionString;
        const url = yield* workerUrl;

        const DatabaseLayer = Layer.merge(
          Database.layer({ connectionString }),
          PgPool.layer({ connectionString })
        );

        const DatabaseServicesLayer = DatabaseTransactionLayer.pipe(
          Layer.provideMerge(DatabaseLayer)
        );

        const InfrastructureLayer = Layer.merge(
          DatabaseServicesLayer,
          Http.Platform
        );

        const ConfiguredServicesLayer = Layer.merge(
          BetterAuth.layerFrom({
            secret: authSecret,
            url,
            trustedOrigins,
          }).pipe(Layer.provideMerge(Mailer.layerDev)),
          Encryption.layerFrom({ key: encryptionKey })
        );

        return backendLayer.pipe(
          Layer.provide(
            HttpRouter.cors({
              allowedOrigins: trustedOrigins,
              allowedMethods: [
                "GET",
                "POST",
                "PUT",
                "PATCH",
                "DELETE",
                "OPTIONS",
              ],
              credentials: true,
            })
          ),
          Layer.provide(ConfiguredServicesLayer),
          Layer.provide(InfrastructureLayer)
        );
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
