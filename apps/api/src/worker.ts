import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Http from "alchemy/Http";
import { Config, Effect, Layer } from "effect";
import { HttpRouter } from "effect/http";

import { ApplicationHyperdrive } from "../../../deployment/database.ts";
import { apiDomainForStage } from "../../../deployment/domains.ts";
import { NotificationsWorker } from "../../notifications/deployment.ts";
import { WebWorker } from "../../web/deployment.ts";
import { ApiWorker } from "../deployment.ts";
import { mailerViaWorkerLayer } from "./adapters/mailer.via-worker.ts";
import { applicationSecrets } from "./application-secrets.ts";
import { apiHttpLayer } from "./composition.ts";

export default ApiWorker.make(
  Effect.gen(function* () {
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const domain = apiDomainForStage(stack.stage);

    return {
      main: import.meta.url,
      ...(stack.stage === "prod" && { name: "recount-client-api-prod" }),
      domain: domain === undefined ? null : { name: domain },
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      dev: { port: 8004, strictPort: true },
      env: {
        WEB_APP_ORIGIN: Effect.gen(function* () {
          const webWorker = yield* WebWorker;

          // Return the Output to keep the reverse URL dependency late-bound.
          return webWorker.url.as<string>();
        }),
      },
    };
  }),
  Effect.gen(function* () {
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;

    const readApplicationSecrets = yield* applicationSecrets;
    const workerUrl = yield* Cloudflare.Worker.URL;

    const hyperdrive = yield* Cloudflare.Hyperdrive.Connect(
      ApplicationHyperdrive
    );

    const notificationsBinding =
      yield* Cloudflare.Workers.bindWorker(NotificationsWorker);

    const mailerLayer = mailerViaWorkerLayer(notificationsBinding);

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

            return apiHttpLayer({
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
