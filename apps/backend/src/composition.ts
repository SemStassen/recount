import { BetterAuth } from "@recount/auth";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Encryption } from "@recount/runtime-server/encryption";
import { SessionRepository } from "@recount/runtime-server/modules/identity";
import {
  WorkspaceQueries,
  WorkspaceRepository,
} from "@recount/runtime-server/modules/workspace";
import { WorkspaceMemberRepository } from "@recount/runtime-server/modules/workspace-member";
import { WorkspaceOperations } from "@recount/runtime-server/operations";
import { Layer } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/unstable/http";
import { RpcSerialization, RpcServer } from "effect/unstable/rpc";
import type { RpcGroup } from "effect/unstable/rpc";

import { BetterAuthRouterLayer } from "./routes/better-auth.ts";
import { ActivitiesRpcHandlersLayer } from "./rpc/activity.ts";
import { ClientsRpcHandlersLayer } from "./rpc/client.ts";
import { IntegrationsRpcHandlersLayer } from "./rpc/integration.ts";
import { ErrorBoundaryRpcMiddlewareLayer } from "./rpc/middleware/error-boundary.ts";
import { SessionRpcMiddlewareLayer } from "./rpc/middleware/session.ts";
import { WorkspaceRpcMiddlewareLayer } from "./rpc/middleware/workspace.ts";
import { ProjectsRpcHandlersLayer } from "./rpc/project.ts";
import { TimeTrackingRpcHandlersLayer } from "./rpc/time-tracking.ts";
import { WorkspacesRpcHandlersLayer } from "./rpc/workspace.ts";

const HealthRouter = HttpRouter.use((router) =>
  router.add("GET", "/health", HttpServerResponse.text("OK"))
);

const RpcImplementationsLayer = Layer.mergeAll(
  ActivitiesRpcHandlersLayer,
  ClientsRpcHandlersLayer,
  IntegrationsRpcHandlersLayer,
  ProjectsRpcHandlersLayer,
  TimeTrackingRpcHandlersLayer,
  WorkspacesRpcHandlersLayer,
  ErrorBoundaryRpcMiddlewareLayer,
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
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(RpcImplementationsLayer)
);

const HttpRoutesLayer = Layer.mergeAll(
  BackendRpcRoutesLayer,
  BetterAuthRouterLayer,
  HealthRouter
).pipe(
  Layer.provide(
    HttpRouter.cors({
      allowedOrigins: ["http://localhost:3000", "http://localhost:3001"],
      allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    })
  )
);

const RepositoriesLayer = Layer.mergeAll(
  SessionRepository.layer,
  WorkspaceRepository.layer,
  WorkspaceMemberRepository.layer
);

const OperationsLayer = WorkspaceOperations.layer.pipe(
  Layer.provide(RepositoriesLayer)
);

const MainLayer = Layer.mergeAll(
  BetterAuth.layer,
  OperationsLayer,
  WorkspaceQueries.layer,
  WorkspaceActorResolver.layer
);

export const BackendLayer = HttpRoutesLayer.pipe(
  Layer.provide(MainLayer),
  Layer.provide(Encryption.layer)
);
