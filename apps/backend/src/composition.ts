import { BetterAuth, BetterAuthConfig } from "@recount/auth";
import { Database } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Encryption } from "@recount/runtime-server/encryption";
import { WorkspaceInvitationRecipientQueries } from "@recount/runtime-server/modules/workspace-invitation";
import { Effect, Layer, Path } from "effect";
import {
  Etag,
  HttpMiddleware,
  HttpRouter,
  HttpServerResponse,
} from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { BackendErrorReporterLayer } from "./error-reporter.ts";
import { BetterAuthRouterLayer } from "./routes/better-auth.ts";
import { ActivitiesRpcHandlersLayer } from "./rpc/activity.ts";
import { ClientsRpcHandlersLayer } from "./rpc/client.ts";
import { IntegrationsRpcHandlersLayer } from "./rpc/integration.ts";
import { ErrorBoundaryRpcMiddlewareLayer } from "./rpc/middleware/error-boundary.ts";
import { SessionRpcMiddlewareLayer } from "./rpc/middleware/session.ts";
import { WorkspaceRpcMiddlewareLayer } from "./rpc/middleware/workspace.ts";
import { ProjectsRpcHandlersLayer } from "./rpc/project.ts";
import { TimeTrackingRpcHandlersLayer } from "./rpc/time-tracking.ts";
import { WorkspaceInvitationManagementRpcHandlersLayer } from "./rpc/workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcHandlersLayer } from "./rpc/workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcHandlersLayer } from "./rpc/workspace-invitation-recipient.ts";
import { WorkspaceMembersRpcHandlersLayer } from "./rpc/workspace-member.ts";
import { WorkspacesRpcHandlersLayer } from "./rpc/workspace.ts";

const HealthRoutesLayer = Layer.unwrap(
  Effect.gen(function* () {
    const database = yield* Database;

    return HttpRouter.use((router) =>
      router.add(
        "GET",
        "/health",
        Effect.gen(function* () {
          yield* database.drizzle.execute("SELECT 1").pipe(Effect.orDie);

          return yield* HttpServerResponse.json(
            { status: "ok" },
            {
              headers: { "cache-control": "no-store" },
            }
          );
        })
      )
    );
  })
);

const RpcImplementationsLayer = Layer.mergeAll(
  ActivitiesRpcHandlersLayer,
  ClientsRpcHandlersLayer,
  IntegrationsRpcHandlersLayer,
  ProjectsRpcHandlersLayer,
  TimeTrackingRpcHandlersLayer,
  WorkspacesRpcHandlersLayer,
  WorkspaceMembersRpcHandlersLayer,
  WorkspaceInvitationManagementRpcHandlersLayer,
  WorkspaceInvitationRecipientRpcHandlersLayer,
  WorkspaceInvitationPublicRpcHandlersLayer.pipe(
    Layer.provide(WorkspaceInvitationRecipientQueries.layer)
  ),
  ErrorBoundaryRpcMiddlewareLayer,
  SessionRpcMiddlewareLayer,
  WorkspaceRpcMiddlewareLayer
);

const RpcRoutesLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof AppRpcs>>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(RpcImplementationsLayer)
);

const HttpRoutesLayer = Layer.mergeAll(
  RpcRoutesLayer,
  BetterAuthRouterLayer,
  HealthRoutesLayer
);

const ApplicationServicesLayer = Layer.mergeAll(
  BackendErrorReporterLayer,
  BetterAuth.layer,
  WorkspaceActorResolver.layer
);

const RuntimeServicesLayer = Layer.mergeAll(
  Encryption.layer,
  Mailer.layerDev,
  Etag.layer,
  Path.layer,
  Layer.succeed(
    HttpMiddleware.TracerDisabledWhen,
    (request) => request.method === "OPTIONS"
  )
);

const CorsLayer = Layer.unwrap(
  Effect.gen(function* () {
    const { trustedOrigins } = yield* BetterAuthConfig;

    return HttpRouter.cors({
      allowedOrigins: [...trustedOrigins],
      allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      credentials: true,
    });
  })
);

const ErrorReportingMiddlewareLayer = HttpRouter.middleware(
  (request) =>
    request.pipe(
      Effect.withErrorReporting,
      Effect.provide(BackendErrorReporterLayer)
    ),
  { global: true }
);

export const BackendLayer = Layer.mergeAll(
  HttpRoutesLayer.pipe(
    Layer.provide(CorsLayer),
    Layer.provide(ApplicationServicesLayer)
  ),
  ErrorReportingMiddlewareLayer
).pipe(Layer.provide(RuntimeServicesLayer));
