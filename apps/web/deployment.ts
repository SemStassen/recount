import {
  BackendConfig,
  backendUrlName,
  PostHogConfig,
} from "@recount/interface/config";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import { Config, Effect, Schema } from "effect";

import { deployment, workerNames } from "../../infra/environment.ts";
import { projectSettings } from "../../infra/project-settings.ts";
import { BackendWorker } from "../backend/deployment.ts";

const defaultPosthogConfig = Schema.decodeSync(PostHogConfig)({
  VITE_POSTHOG_KEY: projectSettings.posthog.key,
  VITE_POSTHOG_HOST: projectSettings.posthog.host,
});

export const Web = Effect.gen(function* () {
  const target = yield* deployment;
  const backend = yield* BackendWorker;

  const posthogConfig = yield* Config.schema(PostHogConfig).pipe(
    Config.withDefault(defaultPosthogConfig)
  );

  const commit = yield* Config.String("DEPLOYMENT_SHA").pipe(
    Config.withDefault("local")
  );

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
      DEPLOYMENT_SHA: commit,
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
