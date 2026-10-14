import {
  BackendConfig,
  backendUrlName,
  PostHogConfig,
} from "@recount/interface/config";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import { Config, Effect, Schema } from "effect";

import { deployment, workerNames } from "../../deployment/stage.ts";
import { BackendWorker } from "../backend/deployment.ts";

export const Web = Effect.gen(function* () {
  const target = yield* deployment;
  const backend = yield* BackendWorker;

  const posthogValues = yield* Config.all({
    VITE_POSTHOG_KEY: Config.String("VITE_POSTHOG_KEY"),
    VITE_POSTHOG_HOST: Config.String("VITE_POSTHOG_HOST"),
  });

  const posthogConfig = yield* Schema.decodeEffect(PostHogConfig)(
    posthogValues
  ).pipe(Effect.orDie);

  return yield* Cloudflare.Website.StaticSite("web", {
    cwd: "apps/web",
    command: "vp run build",
    outdir: "dist",
    memo: false,
    ...(target.stage === "preview"
      ? { preview: { of: workerNames.web, name: target.alchemyStage } }
      : {
          name: workerNames.web,
          domain: target.webDomain,
          workersDev: target.workersDev,
        }),
    assets: { notFoundHandling: "single-page-application" },
    env: {
      [backendUrlName]: backend.url.pipe(
        Output.mapEffect((url) =>
          Schema.decodeUnknownEffect(BackendConfig.fields[backendUrlName])(
            url
          ).pipe(Effect.orDie)
        )
      ),
      ...posthogConfig,
    },
    dev: { command: "vp run dev" },
  });
});
