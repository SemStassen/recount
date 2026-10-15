import * as Alchemy from "alchemy";
import { PLACEHOLDER_STAGE } from "alchemy/Alchemist/Session";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Command from "alchemy/Command";
import * as Docker from "alchemy/Docker";
import * as Neon from "alchemy/Neon";
import * as Secrets from "alchemy/Secrets";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { ClientApiWorker } from "./apps/backend/deployment.ts";
import ClientApiWorkerLayer from "./apps/backend/src/worker.ts";
import NotificationsWorkerLayer from "./apps/notifications/src/worker.ts";
import { WebAppWorker } from "./apps/web/deployment.ts";
import WebAppWorkerLayer from "./apps/web/worker.ts";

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
    const clientApiWorker = yield* ClientApiWorker;
    const webAppWorker = yield* WebAppWorker;

    return {
      clientApi: {
        url: clientApiWorker.url,
      },
      webApp: { url: webAppWorker.url },
    };
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        ClientApiWorkerLayer,
        NotificationsWorkerLayer,
        WebAppWorkerLayer
      ).pipe(Layer.provideMerge(Alchemy.RuntimeContext.phantom))
    )
  )
);
