import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Neon from "alchemy/Neon";
import * as Secrets from "alchemy/Secrets";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { BackendWorker } from "./apps/backend/deployment.ts";
import BackendWorkerLayer from "./apps/backend/src/worker.ts";
import { Web } from "./apps/web/deployment.ts";
import { deploymentAccount, resolveDeployment } from "./infra/config.ts";

// State/provider construction stays in the deployment root so shared config
// cannot pull local deployment tooling into a Worker bundle.
const remoteState = Layer.unwrap(
  deploymentAccount.pipe(Effect.as(Cloudflare.state()), Effect.orDie)
).pipe(Layer.provide(Cloudflare.CloudflareApiLive()), Layer.orDie);

export default Alchemy.Stack(
  "Recount",
  {
    // oxlint-disable-next-line effecttsgo/layer-merge-all-with-dependencies -- Alchemy Stack supplies the shared HttpClient to both provider layers.
    providers: Layer.mergeAll(Cloudflare.providers(), Neon.providers()),
    secrets: ({ alchemyContext, stage }) => {
      if (alchemyContext.dev) {
        return [
          Secrets.DotEnv({
            path: [
              ".env.local",
              "apps/backend/.env.local",
              "apps/web/.env.local",
            ],
          }),
          Secrets.ProcessEnv(),
        ];
      }

      if (stage === "production") {
        return [
          Secrets.ProcessEnv(),
          Secrets.DotEnv({ path: ".env.production.local" }),
        ];
      }

      return [Secrets.ProcessEnv()];
    },
    state: Layer.unwrap(
      Effect.gen(function* () {
        const stage = yield* Alchemy.Stage;
        const dev = yield* Alchemy.ALCHEMY_DEV;

        const isPreviewOnly = yield* Config.Boolean(
          "RECOUNT_PREVIEW_ONLY"
        ).pipe(Config.withDefault(false));

        resolveDeployment(stage, dev, isPreviewOnly);

        return dev ? Alchemy.localState() : remoteState;
      }).pipe(Effect.orDie)
    ),
  },
  Effect.gen(function* () {
    const backendWorker = yield* BackendWorker;

    const web = yield* Web;

    return {
      backendWorker: {
        url: backendWorker.url,
      },
      web: { url: web.url },
    };
  }).pipe(
    Effect.provide(
      BackendWorkerLayer.pipe(
        Layer.provideMerge(Alchemy.RuntimeContext.phantom)
      )
    )
  )
);
