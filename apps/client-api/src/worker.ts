import {
  clientApiDomainForStage,
  localDesktopOrigin,
  localUploadsPath,
} from "@recount/deployment/domains";
import { ClientApiWorker, WebWorker } from "@recount/deployment/workers";
import * as Alchemy from "alchemy";
import { Config, Effect } from "effect";

import { clientApiHttpApp } from "./client-api-http-app.ts";
import { coreFetchViaBinding } from "./core-binding.ts";

export default ClientApiWorker.make(
  Effect.gen(function* () {
    // Props also run during Worker initialization. This guard lets the bundler
    // remove deployment-only configuration and its dependencies from runtime code.
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const domain = clientApiDomainForStage(stack.stage);

    return {
      main: import.meta.url,
      name: `client-api-${stack.stage}`,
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
    const coreFetch = yield* coreFetchViaBinding;

    return {
      fetch: Effect.gen(function* () {
        const webAppOrigin = yield* Config.String("WEB_APP_ORIGIN").pipe(
          Effect.orDie
        );

        return yield* clientApiHttpApp({
          coreFetch,
          trustedOrigins: isLocalDev
            ? [webAppOrigin, localDesktopOrigin]
            : [webAppOrigin],
          ...(isLocalDev && { localUploadsPath }),
        });
      }),
    };
  })
);
