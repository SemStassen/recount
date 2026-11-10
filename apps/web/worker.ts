import type * as Cloudflare from "@alchemy.run/cloudflare";
import { webDomainForStage } from "@recount/deployment/domains";
import { previewAccess } from "@recount/deployment/preview-access";
import { isPreviewStage, productionStage } from "@recount/deployment/stage";
import * as Alchemy from "alchemy";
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

    const posthog = yield* Config.all({
      key: Config.String("VITE_POSTHOG_KEY").pipe(Config.withDefault("")),
      host: Config.String("VITE_POSTHOG_HOST").pipe(Config.withDefault("")),
    });

    // Without both, analytics is off. Production must not ship that way unnoticed.
    if (
      stack.stage === productionStage &&
      (posthog.key === "" || posthog.host === "")
    ) {
      return yield* Effect.die(
        new Error(
          "Set VITE_POSTHOG_KEY and VITE_POSTHOG_HOST in .env.production before deploying."
        )
      );
    }

    return {
      name: `web-app-${stack.stage}`,
      isExternal: true,
      vite: { rootDir: "apps/web" },
      dev: { port: 1337, strictPort: true },
      domain: domain === undefined ? null : { name: domain },
      ...(isPreviewStage(stack.stage) && { access: yield* previewAccess }),
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      assets: { notFoundHandling: "single-page-application" },
      env: {
        VITE_BACKEND_URL: apiWorker.url.as<string>(),
        VITE_POSTHOG_KEY: posthog.key,
        VITE_POSTHOG_HOST: posthog.host,
        VITE_DEVELOPER_TOOLS: isPreviewStage(stack.stage) ? "true" : "",
      },
    } satisfies Cloudflare.WorkerProps;
  }).pipe(Effect.orDie),
  Effect.succeed({})
);
