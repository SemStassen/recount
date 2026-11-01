import { previewComment } from "@recount/deployment/preview-comment";
import { previewDatabaseProviderLayer } from "@recount/deployment/preview-database-provider";
import { isPreviewStage, productionStage } from "@recount/deployment/stage";
import * as Alchemy from "alchemy";
import { PLACEHOLDER_STAGE } from "alchemy/Alchemist/Session";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Command from "alchemy/Command";
import * as Docker from "alchemy/Docker";
import * as GitHub from "alchemy/GitHub";
import * as Planetscale from "alchemy/Planetscale";
import * as Secrets from "alchemy/Secrets";
import { Config, Effect, Layer } from "effect";

import { ApiWorker } from "./apps/api/deployment.ts";
import ApiWorkerLayer from "./apps/api/src/worker.ts";
import { desktopDev } from "./apps/desktop/deployment.ts";
import { LandingWorker } from "./apps/landing/deployment.ts";
import LandingWorkerLayer from "./apps/landing/worker.ts";
import NotificationsWorkerLayer from "./apps/notifications/src/worker.ts";
import { WebWorker } from "./apps/web/deployment.ts";
import WebWorkerLayer from "./apps/web/worker.ts";

// State/provider construction stays in the deployment root so shared config
// cannot pull local deployment tooling into a Worker bundle.

const deploymentProvidersLayer = Layer.mergeAll(
  Cloudflare.providers(),
  // oxlint-disable-next-line effecttsgo/layer-merge-all-with-dependencies -- Alchemy Stack supplies the shared HttpClient to provider layers.
  Planetscale.providers(),
  previewDatabaseProviderLayer,
  Docker.providers(),
  Command.providers(),
  GitHub.providers()
);

const secretsFilesForStage = (stage: string, isLocalDevelopment: boolean) => {
  // Provider inspection (`alchemy provider check-env`) has no stage and reads no secrets.
  if (stage === PLACEHOLDER_STAGE) {
    return [];
  }

  if (isLocalDevelopment) {
    return [".env.development"];
  }

  return [isPreviewStage(stage) ? ".env.preview" : ".env.production"];
};

export default Alchemy.Stack(
  "Recount",
  {
    providers: deploymentProvidersLayer,
    secrets: Secrets.DotEnv(({ stage, alchemyContext }) => ({
      path: secretsFilesForStage(stage, alchemyContext.dev),
    })),
    state: Layer.unwrap(
      Effect.gen(function* () {
        const alchemyStage = yield* Alchemy.Stage;
        const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

        // Native profile/provider inspection builds layers without deploying a stage.
        if (alchemyStage === PLACEHOLDER_STAGE) {
          return Alchemy.localState();
        }

        const isRemoteStage =
          alchemyStage === productionStage || isPreviewStage(alchemyStage);

        if (isLocalDevelopment === isRemoteStage) {
          throw new Error(
            "Remote deployment requires the prod or a pr-<number> stage; dev must use a separate local stage."
          );
        }

        return isLocalDevelopment ? Alchemy.localState() : Cloudflare.state();
      }).pipe(Effect.orDie)
    ),
  },
  Effect.gen(function* () {
    const apiWorker = yield* ApiWorker;
    const webWorker = yield* WebWorker;
    const landingWorker = yield* LandingWorker;

    yield* previewComment({
      landingUrl: landingWorker.url,
      webUrl: webWorker.url,
      apiUrl: apiWorker.url,
    });

    // Desktop starts only on request. Web-only work and hosts without a display can then run the local stack.
    const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

    const withDesktop = yield* Config.Boolean("RECOUNT_DESKTOP").pipe(
      Config.withDefault(false)
    );

    if (isLocalDevelopment && withDesktop) {
      yield* desktopDev;
    }

    return {
      clientApi: {
        url: apiWorker.url,
      },
      webApp: { url: webWorker.url },
      landing: { url: landingWorker.url },
    };
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        ApiWorkerLayer,
        NotificationsWorkerLayer,
        WebWorkerLayer,
        LandingWorkerLayer
      ).pipe(Layer.provideMerge(Alchemy.RuntimeContext.phantom))
    )
  )
);
