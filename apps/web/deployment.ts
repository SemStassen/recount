import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect } from "effect";

import { productionWebDomain } from "../../deployment/deployment.ts";
import { ClientApiWorker } from "../backend/deployment.ts";

export const WebApplication = Effect.gen(function* () {
  const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;
  const clientApiWorker = yield* ClientApiWorker;

  return yield* Cloudflare.Website.StaticSite("web", {
    cwd: "apps/web",
    command: "vp run build",
    outdir: "dist",
    memo: false,
    name: "recount-web",
    domain: isLocalDevelopment ? null : productionWebDomain,
    workersDev: isLocalDevelopment
      ? true
      : { enabled: false, previewsEnabled: false },
    assets: { notFoundHandling: "single-page-application" },
    env: {
      VITE_BACKEND_URL: clientApiWorker.url.as<string>(),
      VITE_POSTHOG_KEY: Config.String("VITE_POSTHOG_KEY").pipe(
        Config.withDefault("")
      ),
      VITE_POSTHOG_HOST: Config.String("VITE_POSTHOG_HOST"),
    },
    dev: { command: "vp run dev" },
  });
});
