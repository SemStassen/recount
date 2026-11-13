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
      // vite.config.ts reads these two from the same file to upload source maps.
      personalApiKey: Config.String("POSTHOG_PERSONAL_API_KEY").pipe(
        Config.withDefault("")
      ),
      projectId: Config.String("POSTHOG_PROJECT_ID").pipe(
        Config.withDefault("")
      ),
    });

    // Without all four, analytics is off or error stack traces stay minified. Production
    // must not ship that way unnoticed.
    if (
      stack.stage === productionStage &&
      Object.values(posthog).includes("")
    ) {
      return yield* Effect.die(
        new Error(
          "Set VITE_POSTHOG_KEY, VITE_POSTHOG_HOST, POSTHOG_PERSONAL_API_KEY and POSTHOG_PROJECT_ID in .env.production before deploying."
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
