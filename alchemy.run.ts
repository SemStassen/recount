import * as Alchemy from "alchemy";
import { PLACEHOLDER_STAGE } from "alchemy/Alchemist/Session";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Command from "alchemy/Command";
import * as Docker from "alchemy/Docker";
import * as Neon from "alchemy/Neon";
import * as Secrets from "alchemy/Secrets";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { ApiWorker } from "./apps/api/deployment.ts";
import ApiWorkerLayer from "./apps/api/src/worker.ts";
import NotificationsWorkerLayer from "./apps/notifications/src/worker.ts";
import { WebWorker } from "./apps/web/deployment.ts";
import WebWorkerLayer from "./apps/web/worker.ts";

// State/provider construction stays in the deployment root so shared config
// cannot pull local deployment tooling into a Worker bundle.

const deploymentProviders = Layer.mergeAll(
  Cloudflare.providers(),
  // oxlint-disable-next-line effecttsgo/layer-merge-all-with-dependencies -- Alchemy Stack supplies the shared HttpClient to provider layers.
  Neon.providers(),
  Docker.providers(),
  Command.providers()
);

export default Alchemy.Stack(
  "Recount",
  {
    providers: deploymentProviders,
    secrets: Secrets.DotEnv(({ alchemyContext }) => ({
      path: alchemyContext.dev ? ".env.development" : ".env.production",
    })),
    state: Layer.unwrap(
      Effect.gen(function* () {
        const alchemyStage = yield* Alchemy.Stage;
        const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

        // Native profile/provider inspection builds layers without deploying a stage.
        if (alchemyStage === PLACEHOLDER_STAGE) {
          return Alchemy.localState();
        }

        if (
          (isLocalDevelopment && alchemyStage === "prod") ||
          (!isLocalDevelopment && alchemyStage !== "prod")
        ) {
          throw new Error(
            "Remote deployment requires the prod stage; dev must use a separate local stage."
          );
        }

        return isLocalDevelopment ? Alchemy.localState() : Cloudflare.state();
      }).pipe(Effect.orDie)
    ),
  },
  Effect.gen(function* () {
    const apiWorker = yield* ApiWorker;
    const webWorker = yield* WebWorker;

    return {
      clientApi: {
        url: apiWorker.url,
      },
      webApp: { url: webWorker.url },
    };
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        ApiWorkerLayer,
        NotificationsWorkerLayer,
        WebWorkerLayer
      ).pipe(Layer.provideMerge(Alchemy.RuntimeContext.phantom))
    )
  )
);
