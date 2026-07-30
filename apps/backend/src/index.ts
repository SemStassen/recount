import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { BetterAuth } from "@recount/auth";
import { Authorization } from "@recount/authorization";
import { Database } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { ProjectAssignments, ProjectCommands } from "@recount/project";
import {
  ProjectManagementFlows,
  ProjectRepositoryLayer,
  TimeTrackingFlows,
  TimeTrackingRepositoryLayer,
} from "@recount/runtime-server";
import { TimeTrackingCommands } from "@recount/time-tracking";
import { Config, Layer } from "effect";
import {
  HttpMiddleware,
  HttpRouter,
  HttpServerResponse,
} from "effect/unstable/http";

import { BetterAuthRoutesLayer } from "./routes/better-auth";

const HealthRouter = HttpRouter.use((router) =>
  router.add("GET", "/health", HttpServerResponse.text("OK"))
);

const HttpRoutesLayer = Layer.mergeAll(
  BetterAuthRoutesLayer,
  HealthRouter
).pipe(
  Layer.provide(
    HttpRouter.cors({
      allowedOrigins: [],
      allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    })
  )
);

const RepositoriesLayer = Layer.merge(
  ProjectRepositoryLayer,
  TimeTrackingRepositoryLayer
);

const ProjectCapabilitiesLayer = Layer.merge(
  ProjectCommands.layer,
  ProjectAssignments.layer
).pipe(Layer.provide(RepositoriesLayer));

const TimeTrackingCommandsLayer = TimeTrackingCommands.layer.pipe(
  Layer.provide(Layer.merge(RepositoriesLayer, ProjectCapabilitiesLayer))
);

const CommandsLayer = Layer.merge(
  ProjectCapabilitiesLayer,
  TimeTrackingCommandsLayer
);

const FlowsLayer = Layer.merge(
  ProjectManagementFlows.layer,
  TimeTrackingFlows.layer
).pipe(Layer.provide(CommandsLayer), Layer.provide(Authorization.layer));

const MainLayer = Layer.mergeAll(BetterAuth.layer, FlowsLayer).pipe(
  Layer.provide(Database.layer),
  Layer.provide(Mailer.layerDev)
);

const ServerLayer = HttpRouter.serve(HttpRoutesLayer).pipe(
  Layer.provide(
    Layer.succeed(
      HttpMiddleware.TracerDisabledWhen,
      (request) => request.method === "OPTIONS"
    )
  ),
  Layer.provide(MainLayer),
  Layer.provide(
    BunHttpServer.layerConfig(
      Config.all({
        port: Config.port("PORT"),
        idleTimeout: Config.succeed(120),
      })
    )
  )
);

BunRuntime.runMain(Layer.launch(ServerLayer));
