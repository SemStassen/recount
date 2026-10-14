import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer, Schema } from "effect";
import { HttpRouter } from "effect/http";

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
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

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

    const readApplicationSecrets = yield* applicationSecrets;

    const trustedOrigins = isLocalDevelopment
      ? yield* Config.Array(Schema.String, "TRUSTED_ORIGINS")
      : [`https://${productionWebDomain}`];

    const workerUrl = yield* Cloudflare.Worker.URL;

    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(DatabaseConnection);

    return {
      // Build inside each invocation so pools share the request's lifetime.
      fetch: HttpRouter.toHttpEffect(
        Layer.unwrap(
          Effect.gen(function* () {
            const { authSecret, encryptionKey } = yield* readApplicationSecrets;

            const connectionString = yield* hyperdrive.connectionString;
            const url = yield* workerUrl;

            return backendLayer({
              db: { connectionString },
              auth: { secret: authSecret, baseUrl: url, trustedOrigins },
              encryption: {
                key: encryptionKey,
              },
            }).pipe(Layer.provide(Http.Platform));
          })
        )
      ).pipe(Effect.flatten),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
