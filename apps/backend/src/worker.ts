import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { DatabaseConnection } from "../../../deployment/database.ts";
import { productionClientApiDomain } from "../../../deployment/domains.ts";
import { NotificationsWorker } from "../../notifications/deployment.ts";
import { WebAppWorker } from "../../web/deployment.ts";
import { ClientApiWorker } from "../deployment.ts";
import { applicationSecrets } from "./application-secrets.ts";
import { backendLayer } from "./composition.ts";
import { mailerViaWorkerLayer } from "./mailer.via-worker.ts";

export default ClientApiWorker.make(
  Effect.gen(function* () {
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;

    return {
      main: import.meta.url,
      ...(stack.stage === "prod" && { name: "recount-client-api-prod" }),
      domain:
        stack.stage === "prod" ? { name: productionClientApiDomain } : null,
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      dev: { port: 8004, strictPort: true },
      env: {
        WEB_APP_ORIGIN: Effect.gen(function* () {
          const webAppWorker = yield* WebAppWorker;

          // Return the Output to keep the reverse URL dependency late-bound.
          return webAppWorker.url.as<string>();
        }),
      },
    };
  }),
  Effect.gen(function* () {
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;

    const readApplicationSecrets = yield* applicationSecrets;
    const workerUrl = yield* Cloudflare.Worker.URL;
    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(DatabaseConnection);

    const notifications =
      yield* Cloudflare.Workers.bindWorker(NotificationsWorker);

    const mailerLayer = mailerViaWorkerLayer(notifications);

    return {
      // Build inside each invocation so pools share the request's lifetime.
      fetch: HttpRouter.toHttpEffect(
        Layer.unwrap(
          Effect.gen(function* () {
            const { authSecret, encryptionKey } = yield* readApplicationSecrets;

            const connectionString = yield* hyperdrive.connectionString;
            const url = yield* workerUrl;

            const webAppOrigin = yield* Config.String("WEB_APP_ORIGIN").pipe(
              Effect.orDie
            );

            const trustedOrigins = [webAppOrigin];

            if (isLocalDev) {
              trustedOrigins.push("http://localhost:3001");
            }

            return backendLayer({
              db: { connectionString },
              auth: { secret: authSecret, baseUrl: url, trustedOrigins },
              encryption: {
                key: encryptionKey,
              },
            }).pipe(Layer.provide(mailerLayer), Layer.provide(Http.Platform));
          })
        )
      ).pipe(Effect.flatten),
    };
  }).pipe(Effect.provide(Cloudflare.Hyperdrive.ConnectBinding))
);
