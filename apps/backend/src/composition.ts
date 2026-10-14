import { BetterAuth } from "@recount/auth";
import type { BetterAuthOptions } from "@recount/auth";
import type { DatabaseOptions } from "@recount/db";
import { Database, DatabaseTransactionLayer, PgPool } from "@recount/db";
import { Mailer } from "@recount/notifications";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import { WorkspaceActorResolver } from "@recount/runtime-server/auth";
import { Encryption } from "@recount/runtime-server/encryption";
import type { EncryptionOptions } from "@recount/runtime-server/encryption";
import { WorkspaceInvitationRecipientQueries } from "@recount/runtime-server/modules/workspace-invitation";
import { Effect, Layer } from "effect";
import { HttpMiddleware, HttpRouter, HttpServerResponse } from "effect/http";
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

const RuntimeServicesLayer = Layer.succeed(
  HttpMiddleware.TracerDisabledWhen,
  (request) => request.method === "OPTIONS"
);

const ApplicationServicesLayer = Layer.mergeAll(
  BackendErrorReporterLayer,
  WorkspaceActorResolver.layer
);

export const backendLayer = (config: {
  readonly db: DatabaseOptions;
  readonly auth: BetterAuthOptions;
  readonly encryption: EncryptionOptions;
}) => {
  const DatabaseLayer = Layer.merge(
    Database.layer(config.db),
    PgPool.layer(config.db)
  );

  const DatabaseServicesLayer = DatabaseTransactionLayer.pipe(
    Layer.provideMerge(DatabaseLayer)
  );

  const ConfiguredServicesLayer = Layer.merge(
    BetterAuth.layerFrom(config.auth).pipe(Layer.provideMerge(Mailer.layerDev)),
    Encryption.layerFrom(config.encryption)
  );

  return HttpRoutesLayer.pipe(
    Layer.provide(ApplicationServicesLayer),
    Layer.provide(
      HttpRouter.cors({
        allowedOrigins: config.auth.trustedOrigins,
        allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        credentials: true,
      })
    ),
    Layer.provide(RuntimeServicesLayer),
    Layer.provide(ConfiguredServicesLayer),
    Layer.provide(DatabaseServicesLayer),
    Layer.orDie
  );
};
