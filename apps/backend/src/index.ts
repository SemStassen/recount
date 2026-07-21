import { BunHttpServer, BunRuntime } from "@effect/platform-bun";
import { BetterAuth } from "@recount/auth";
import { Authorization } from "@recount/authorization";
import { Database } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { ProjectCommands, ProjectRepository } from "@recount/project";
import {
  makeTimeTrackingRepository,
  makeProjectRepository,
  ProjectManagementFlows,
  TimeTrackingFlows,
} from "@recount/runtime-server";
import {
  TimeTrackingCommands,
  TimeTrackingRepository,
} from "@recount/time-tracking";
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

const ProjectRepositoryLayer = Layer.effect(
  ProjectRepository,
  makeProjectRepository
);
const ProjectCommandsLayer = Layer.effect(
  ProjectCommands,
  ProjectCommands.make
).pipe(Layer.provide(ProjectRepositoryLayer));
const ProjectManagementFlowsLayer = Layer.effect(
  ProjectManagementFlows,
  ProjectManagementFlows.make
).pipe(Layer.provide(Authorization.layer), Layer.provide(ProjectCommandsLayer));
const TimeTrackingRepositoryLayer = Layer.effect(
  TimeTrackingRepository,
  makeTimeTrackingRepository
);
const TimeTrackingCommandsLayer = TimeTrackingCommands.layer.pipe(
  Layer.provide(TimeTrackingRepositoryLayer)
);
const TimeTrackingFlowsLayer = TimeTrackingFlows.layer.pipe(
  Layer.provide(Authorization.layer),
  Layer.provide(TimeTrackingCommandsLayer)
);

const MainLayer = Layer.mergeAll(
  BetterAuth.layer,
  ProjectManagementFlowsLayer,
  TimeTrackingFlowsLayer
).pipe(Layer.provide(Database.layer), Layer.provide(Mailer.layerDev));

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
