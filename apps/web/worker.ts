import { webDomainForStage } from "@recount/deployment/domains";
import { previewAccess } from "@recount/deployment/preview-access";
import { isPreviewStage, productionStage } from "@recount/deployment/stage";
import * as Alchemy from "alchemy";
import type * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect } from "effect";

import { ApiWorker } from "../api/deployment.ts";
import { WebWorker } from "./deployment.ts";

// Website.Vite wraps these Worker props but does not expose a .make Layer.
export default WebWorker.make(
  Effect.gen(function* () {
    const stack = yield* Alchemy.Stack;
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const apiWorker = yield* ApiWorker;
    const domain = webDomainForStage(stack.stage);

    const posthogKey = yield* Config.String("VITE_POSTHOG_KEY").pipe(
      Config.withDefault("")
    );

    // Without a key, analytics is off. Production must not ship that way unnoticed.
    if (stack.stage === productionStage && posthogKey === "") {
      return yield* Effect.die(
        new Error("Set VITE_POSTHOG_KEY in .env.production before deploying.")
      );
    }

    return {
      name: `web-app-${stack.stage}`,
      isExternal: true,
      vite: { rootDir: "apps/web" },
      dev: { port: 1337, strictPort: true },
      domain: domain === undefined ? null : { name: domain },
      ...(isPreviewStage(stack.stage) && { access: previewAccess }),
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      assets: { notFoundHandling: "single-page-application" },
      env: {
        VITE_BACKEND_URL: apiWorker.url.as<string>(),
        VITE_POSTHOG_KEY: posthogKey,
        VITE_POSTHOG_HOST: Config.String("VITE_POSTHOG_HOST"),
      },
    } satisfies Cloudflare.WorkerProps;
  }).pipe(Effect.orDie),
  Effect.succeed({})
);
