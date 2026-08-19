import { BetterAuth } from "@recount/auth";
import { Authorization } from "@recount/authorization";
import { IdentityCommands } from "@recount/identity";
import { ProjectCommands } from "@recount/project";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import {
  ProjectOperations,
  ProjectRepositoryLayer,
  SessionRepositoryLayer,
  TimeTrackingOperations,
  TimeTrackingRepositoryLayer,
  WorkspaceContextResolver,
  WorkspaceMemberRepositoryLayer,
  WorkspaceOperations,
  WorkspaceRepositoryLayer,
} from "@recount/runtime-server";
import { TimeTrackingCommands } from "@recount/time-tracking";
import { WorkspaceCommands } from "@recount/workspace";
import { WorkspaceMemberCommands } from "@recount/workspace-member";
import { Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/unstable/http";
import { RpcSerialization, RpcServer } from "effect/unstable/rpc";
import type { RpcGroup } from "effect/unstable/rpc";

import { BetterAuthRoutesLayer } from "./routes/better-auth.ts";
import { SessionRpcMiddlewareLayer } from "./rpc/middleware/session.ts";
import { WorkspaceRpcMiddlewareLayer } from "./rpc/middleware/workspace.ts";
import { ProjectsRpcHandlersLayer } from "./rpc/project.ts";
import { TimeTrackingRpcHandlersLayer } from "./rpc/time-tracking.ts";
import { WorkspacesRpcHandlersLayer } from "./rpc/workspace.ts";

const HealthRouter = HttpRouter.use((router) =>
  router.add("GET", "/health", HttpServerResponse.text("OK"))
);

const RpcImplementationsLayer = Layer.mergeAll(
  ProjectsRpcHandlersLayer,
  TimeTrackingRpcHandlersLayer,
  WorkspacesRpcHandlersLayer,
  SessionRpcMiddlewareLayer,
  WorkspaceRpcMiddlewareLayer
);

const BackendRpcRoutesLayer = RpcServer.layerHttp<
  RpcGroup.Rpcs<typeof AppRpcs>
>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(RpcSerialization.layerJson),
  Layer.provide(RpcImplementationsLayer)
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

const RepositoriesLayer = Layer.mergeAll(
  SessionRepositoryLayer,
  ProjectRepositoryLayer,
  TimeTrackingRepositoryLayer,
  WorkspaceRepositoryLayer,
  WorkspaceMemberRepositoryLayer
);

const CommandsLayer = Layer.mergeAll(
  IdentityCommands.layer,
  ProjectCommands.layer,
  TimeTrackingCommands.layer,
  WorkspaceCommands.layer,
  WorkspaceMemberCommands.layer
).pipe(Layer.provide(RepositoriesLayer));

const OperationsLayer = Layer.mergeAll(
  ProjectOperations.layer,
  TimeTrackingOperations.layer,
  WorkspaceOperations.layer
).pipe(Layer.provide(CommandsLayer), Layer.provide(Authorization.layer));

const MainLayer = Layer.mergeAll(
  BetterAuth.layer,
  OperationsLayer,
  WorkspaceContextResolver.layer
);

export const BackendLayer = HttpRoutesLayer.pipe(Layer.provide(MainLayer));
