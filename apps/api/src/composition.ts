import type { DatabaseOptions } from "@recount/db";
import { Database, TransactionPgLayer, PgPool } from "@recount/db";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import {
  BetterAuth,
  WorkspaceActorResolver,
} from "@recount/runtime-server/auth";
import type { BetterAuthOptions } from "@recount/runtime-server/auth";
import { Encryption } from "@recount/runtime-server/encryption";
import type { EncryptionOptions } from "@recount/runtime-server/encryption";
import { WorkspaceInvitationRecipientQueries } from "@recount/runtime-server/workspace-invitation";
import { Effect, Layer } from "effect";
import {
  FetchHttpClient,
  HttpMiddleware,
  HttpRouter,
  HttpServerResponse,
} from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { ApiErrorReporterLayer } from "./error-reporter.ts";
import { BetterAuthRouterLayer } from "./routes/better-auth.ts";
import { ActivityRpcHandlersLayer } from "./rpc/activity.ts";
import { ClientRpcHandlersLayer } from "./rpc/client.ts";
import { IntegrationRpcHandlersLayer } from "./rpc/integration.ts";
import { ErrorBoundaryRpcMiddlewareLayer } from "./rpc/middleware/error-boundary.ts";
import { SessionRpcMiddlewareLayer } from "./rpc/middleware/session.ts";
import { WorkspaceRpcMiddlewareLayer } from "./rpc/middleware/workspace.ts";
import { ProjectRpcHandlersLayer } from "./rpc/project.ts";
import { SupportRpcHandlersLayer } from "./rpc/support.ts";
import { TimeTrackingRpcHandlersLayer } from "./rpc/time-tracking.ts";
import { UserPreferencesRpcHandlersLayer } from "./rpc/user-preferences.ts";
import { WorkspaceInvitationManagementRpcHandlersLayer } from "./rpc/workspace-invitation-management.ts";
import { WorkspaceInvitationPublicRpcHandlersLayer } from "./rpc/workspace-invitation-public.ts";
import { WorkspaceInvitationRecipientRpcHandlersLayer } from "./rpc/workspace-invitation-recipient.ts";
import { WorkspaceMemberRpcHandlersLayer } from "./rpc/workspace-member.ts";
import { WorkspaceRpcHandlersLayer } from "./rpc/workspace.ts";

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
  ActivityRpcHandlersLayer,
  ClientRpcHandlersLayer,
  IntegrationRpcHandlersLayer,
  ProjectRpcHandlersLayer,
  SupportRpcHandlersLayer,
  TimeTrackingRpcHandlersLayer,
  UserPreferencesRpcHandlersLayer,
  WorkspaceRpcHandlersLayer,
  WorkspaceMemberRpcHandlersLayer,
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
  ApiErrorReporterLayer,
  WorkspaceActorResolver.layer
);

export const apiHttpLayer = (config: {
  readonly db: DatabaseOptions;
  readonly auth: BetterAuthOptions;
  readonly encryption: EncryptionOptions;
}) => {
  const DatabaseLayer = Layer.merge(
    Database.layer(config.db),
    PgPool.layer(config.db)
  );

  const DatabaseServicesLayer = TransactionPgLayer.pipe(
    Layer.provideMerge(DatabaseLayer)
  );

  const ConfiguredServicesLayer = Layer.mergeAll(
    BetterAuth.layer(config.auth),
    Encryption.layer(config.encryption),
    FetchHttpClient.layer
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
