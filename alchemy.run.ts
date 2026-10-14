import * as Alchemy from "alchemy";
import { PLACEHOLDER_STAGE } from "alchemy/Alchemist/Session";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Command from "alchemy/Command";
import * as Docker from "alchemy/Docker";
import * as Neon from "alchemy/Neon";
import * as Secrets from "alchemy/Secrets";
import * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { BackendWorker } from "./apps/backend/deployment.ts";
import BackendWorkerLayer from "./apps/backend/src/worker.ts";
import { Web } from "./apps/web/deployment.ts";
import { resolveStage } from "./deployment/stage.ts";

// State/provider construction stays in the deployment root so shared config
// cannot pull local deployment tooling into a Worker bundle.

/* oxlint-disable-next-line effecttsgo/layer-merge-all-with-dependencies -- Alchemy Stack supplies the shared HttpClient to provider layers. */
const providers = Layer.mergeAll(
  Cloudflare.providers(),
  // oxlint-disable-next-line effecttsgo/layer-merge-all-with-dependencies -- Alchemy Stack supplies the shared HttpClient to provider layers.
  Neon.providers(),
  Docker.providers(),
  Command.providers()
);

export default Alchemy.Stack(
  "Recount",
  {
    providers,
    secrets: ({ alchemyContext }) => {
      if (alchemyContext.dev) {
        return [Secrets.DotEnv({ path: ".env.local" }), Secrets.ProcessEnv()];
      }

      return [Secrets.DotEnv(), Secrets.ProcessEnv()];
    },
    state: Layer.unwrap(
      Effect.gen(function* () {
        const stage = yield* Alchemy.Stage;
        const dev = yield* Alchemy.ALCHEMY_DEV;

        const isPreviewOnly = yield* Config.Boolean(
          "RECOUNT_PREVIEW_ONLY"
        ).pipe(Config.withDefault(false));

        // Native profile/provider inspection builds layers without deploying a stage.
        if (stage === PLACEHOLDER_STAGE) {
          return Alchemy.localState();
        }

        resolveStage(stage, dev, isPreviewOnly);

        return dev ? Alchemy.localState() : Cloudflare.state();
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
