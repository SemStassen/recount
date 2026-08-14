import { BetterAuth } from "@recount/auth";
import { Authorization } from "@recount/authorization";
import { Mailer } from "@recount/notifications";
import { ProjectCommands } from "@recount/project";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import {
  ProjectsOperations,
  ProjectRepositoryLayer,
  TimeTrackingOperations,
  TimeTrackingRepositoryLayer,
  WorkspaceContextResolver,
} from "@recount/runtime-server";
import { TimeTrackingCommands } from "@recount/time-tracking";
import { Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/unstable/http";
import { RpcSerialization, RpcServer } from "effect/unstable/rpc";
import type { RpcGroup } from "effect/unstable/rpc";

import { BetterAuthRoutesLayer } from "./routes/better-auth.ts";
import { BackendRpcServerLayer } from "./rpc/server.ts";

const HealthRouter = HttpRouter.use((router) =>
  router.add("GET", "/health", HttpServerResponse.text("OK"))
);

const BackendRpcRoutesLayer = RpcServer.layerHttp<
  RpcGroup.Rpcs<typeof AppRpcs>
>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(RpcSerialization.layerJson),
  Layer.provide(BackendRpcServerLayer)
);

const HttpRoutesLayer = Layer.mergeAll(
  BackendRpcRoutesLayer,
  BetterAuthRoutesLayer,
  HealthRouter
).pipe(
  Layer.provide(
    HttpRouter.cors({
      allowedOrigins: ["http://localhost:3000"],
      allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    })
  )
);

const RepositoriesLayer = Layer.merge(
  ProjectRepositoryLayer,
  TimeTrackingRepositoryLayer
);

const CommandsLayer = Layer.merge(
  ProjectCommands.layer,
  TimeTrackingCommands.layer
).pipe(Layer.provide(RepositoriesLayer));

const OperationsLayer = Layer.merge(
  ProjectsOperations.layer,
  TimeTrackingOperations.layer
).pipe(Layer.provide(CommandsLayer), Layer.provide(Authorization.layer));

const MainLayer = Layer.mergeAll(
  BetterAuth.layer,
  OperationsLayer,
  WorkspaceContextResolver.layer
).pipe(Layer.provide(Mailer.layerDev));

export const BackendLayer = HttpRoutesLayer.pipe(Layer.provide(MainLayer));
