import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Docker from "@alchemy.run/docker";
import * as GitHub from "@alchemy.run/github";
import * as Planetscale from "@alchemy.run/planetscale";
import ClientApiWorkerLayer from "@recount/client-api/worker";
import CoreWorkerLayer from "@recount/core/worker";
import { previewComment } from "@recount/deployment/preview-comment";
import { isPreviewStage, productionStage } from "@recount/deployment/stage";
import {
  ClientApiWorker,
  LandingWorker,
  McpWorker,
  WebWorker,
} from "@recount/deployment/workers";
import LandingWorkerLayer from "@recount/landing/worker";
import McpWorkerLayer from "@recount/mcp/worker";
import NotificationsWorkerLayer from "@recount/notifications/worker";
import WebWorkerLayer from "@recount/web/worker";
import * as Alchemy from "alchemy";
import { PLACEHOLDER_STAGE } from "alchemy/Alchemist/Operations";
import * as Command from "alchemy/Command";
import * as Secrets from "alchemy/Secrets";
import { Config, Effect, Layer } from "effect";

import { desktopDev } from "./desktop-dev.ts";
import { previewDatabaseProviderLayer } from "./preview-database/provider.ts";

// State/provider construction stays in the stack root so shared config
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
        const stage = yield* Alchemy.Stage;
        const isLocalDevelopment = yield* Alchemy.ALCHEMY_DEV;

        // Native profile/provider inspection builds layers without deploying a stage.
        if (stage === PLACEHOLDER_STAGE) {
          return Alchemy.localState();
        }

        const isRemoteStage =
          stage === productionStage || isPreviewStage(stage);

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
    const clientApiWorker = yield* ClientApiWorker;
    const mcpWorker = yield* McpWorker;
    const webWorker = yield* WebWorker;
    const landingWorker = yield* LandingWorker;

    yield* previewComment({
      landingUrl: landingWorker.url,
      webUrl: webWorker.url,
      clientApiUrl: clientApiWorker.url,
      mcpUrl: mcpWorker.url,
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
      clientApi: { url: clientApiWorker.url },
      mcp: { url: mcpWorker.url },
      webApp: { url: webWorker.url },
      landing: { url: landingWorker.url },
    };
  }).pipe(
    Effect.provide(
      Layer.mergeAll(
        CoreWorkerLayer,
        ClientApiWorkerLayer,
        McpWorkerLayer,
        NotificationsWorkerLayer,
        WebWorkerLayer,
        LandingWorkerLayer
      ).pipe(Layer.provideMerge(Alchemy.RuntimeContext.phantom))
    )
  )
);
