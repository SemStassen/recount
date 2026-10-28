import {
  uploadsDomainForStage,
  webDomainForStage,
} from "@recount/deployment/domains";
import { previewAccess } from "@recount/deployment/preview-access";
import { isPreviewStage, productionStage } from "@recount/deployment/stage";
import * as Alchemy from "alchemy";
import type * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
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
    const uploadsDomain = uploadsDomainForStage(stack.stage);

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
      ...(isPreviewStage(stack.stage) && { access: previewAccess }),
      workersDev: isLocalDev
        ? true
        : { enabled: false, previewsEnabled: false },
      assets: { notFoundHandling: "single-page-application" },
      env: {
        VITE_BACKEND_URL: apiWorker.url.as<string>(),
        VITE_UPLOADS_URL:
          uploadsDomain === undefined
            ? apiWorker.url.pipe(Output.map((url) => `${url}/uploads`))
            : `https://${uploadsDomain}`,
        VITE_POSTHOG_KEY: posthog.key,
        VITE_POSTHOG_HOST: posthog.host,
      },
    } satisfies Cloudflare.WorkerProps;
  }).pipe(Effect.orDie),
  Effect.succeed({})
);
