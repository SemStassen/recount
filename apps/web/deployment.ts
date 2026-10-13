import {
  BackendConfig,
  backendUrlName,
  PostHogConfig,
} from "@recount/interface/config";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import { Config, Effect, Schema } from "effect";

import { deployment, workerNames } from "../../infra/environment.ts";
import { BackendWorker } from "../backend/deployment.ts";

export const Web = Effect.gen(function* () {
  const target = yield* deployment;
  const backend = yield* BackendWorker;
  const posthogConfig = yield* Config.schema(PostHogConfig);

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
