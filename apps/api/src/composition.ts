import type { DatabaseOptions } from "@recount/db";
import { Database, transactionPgLayer, PgPool } from "@recount/db";
import { AppRpcs } from "@recount/protocol/rpc/v1";
import type { DesktopVersion } from "@recount/protocol/rpc/v1";
import {
  BetterAuth,
  WorkspaceActorResolver,
} from "@recount/runtime-server/auth";
import type { BetterAuthOptions } from "@recount/runtime-server/auth";
import { Encryption } from "@recount/runtime-server/encryption";
import type { EncryptionOptions } from "@recount/runtime-server/encryption";
import { FileUrls } from "@recount/runtime-server/file";
import { WorkspaceInvitationRecipientQueries } from "@recount/runtime-server/workspace-invitation";
import { Data, Layer, Option } from "effect";
import { FetchHttpClient, HttpMiddleware, HttpRouter } from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { healthRouterLayer } from "#routes/health.ts";

import { localUploadsPath } from "../deployment.ts";
import { apiErrorReporterLayer } from "./error-reporter.ts";
import { betterAuthRouterLayer } from "./routes/better-auth.ts";
import { localUploadsRouterLayer } from "./routes/local-uploads.ts";
import { activityRpcHandlersLayer } from "./rpc/activity.ts";
import { billingRpcHandlersLayer } from "./rpc/billing.ts";
import { clientRpcHandlersLayer } from "./rpc/client.ts";
import { fileRpcHandlersLayer } from "./rpc/file.ts";
import { integrationRpcHandlersLayer } from "./rpc/integration.ts";
import { desktopVersionRpcMiddlewareLayer } from "./rpc/middleware/desktop-version.ts";
import { errorBoundaryRpcMiddlewareLayer } from "./rpc/middleware/error-boundary.ts";
import { sessionRpcMiddlewareLayer } from "./rpc/middleware/session.ts";
import { workspaceRpcMiddlewareLayer } from "./rpc/middleware/workspace.ts";
import { projectRpcHandlersLayer } from "./rpc/project.ts";
import { supportRpcHandlersLayer } from "./rpc/support.ts";
import { syncRpcHandlersLayer } from "./rpc/sync.ts";
import { timeTrackingRpcHandlersLayer } from "./rpc/time-tracking.ts";
import { userPreferencesRpcHandlersLayer } from "./rpc/user-preferences.ts";
import { workspaceInvitationManagementRpcHandlersLayer } from "./rpc/workspace-invitation-management.ts";
import { workspaceInvitationPublicRpcHandlersLayer } from "./rpc/workspace-invitation-public.ts";
import { workspaceInvitationRecipientRpcHandlersLayer } from "./rpc/workspace-invitation-recipient.ts";
import { workspaceMemberRpcHandlersLayer } from "./rpc/workspace-member.ts";
import { workspaceRpcHandlersLayer } from "./rpc/workspace.ts";

/**
 * The oldest desktop build the server serves. Raise it after a release that older builds cannot
 * follow, or to retire a faulty build. A server deploy applies it; no desktop release is needed.
 */
const minimumDesktopVersion: Option.Option<DesktopVersion> = Option.none();

const rpcImplementationsLayer = Layer.mergeAll(
  activityRpcHandlersLayer,
  billingRpcHandlersLayer,
  clientRpcHandlersLayer,
  fileRpcHandlersLayer,
  integrationRpcHandlersLayer,
  projectRpcHandlersLayer,
  supportRpcHandlersLayer,
  syncRpcHandlersLayer,
  timeTrackingRpcHandlersLayer,
  userPreferencesRpcHandlersLayer,
  workspaceRpcHandlersLayer,
  workspaceMemberRpcHandlersLayer,
  workspaceInvitationManagementRpcHandlersLayer,
  workspaceInvitationRecipientRpcHandlersLayer,
  workspaceInvitationPublicRpcHandlersLayer.pipe(
    Layer.provide(WorkspaceInvitationRecipientQueries.layer)
  ),
  errorBoundaryRpcMiddlewareLayer,
  desktopVersionRpcMiddlewareLayer(minimumDesktopVersion),
  sessionRpcMiddlewareLayer,
  workspaceRpcMiddlewareLayer
);

const rpcRoutesLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof AppRpcs>>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(rpcImplementationsLayer)
);

const httpRoutesLayer = Layer.mergeAll(
  rpcRoutesLayer,
  betterAuthRouterLayer,
  healthRouterLayer
);

const runtimeServicesLayer = Layer.succeed(
  HttpMiddleware.TracerDisabledWhen,
  (request) => request.method === "OPTIONS"
);

const applicationServicesLayer = Layer.mergeAll(
  apiErrorReporterLayer,
  WorkspaceActorResolver.layer
);

/** Local dev serves uploads from the API, as local R2 has no public domain. */
export type UploadsHosting = Data.TaggedEnum<{
  Local: { readonly apiUrl: string };
  Domain: { readonly url: string };
}>;

export const UploadsHosting = Data.taggedEnum<UploadsHosting>();

export const apiHttpLayer = (config: {
  readonly db: DatabaseOptions;
  readonly auth: BetterAuthOptions;
  readonly encryption: EncryptionOptions;
  readonly uploads: UploadsHosting;
}) => {
  const uploadsUrl = UploadsHosting.$match(config.uploads, {
    Local: ({ apiUrl }) => `${apiUrl}${localUploadsPath}`,
    Domain: ({ url }) => url,
  });

  const databaseLayer = Layer.merge(
    Database.layer(config.db),
    PgPool.layer(config.db)
  );

  const databaseServicesLayer = transactionPgLayer.pipe(
    Layer.provideMerge(databaseLayer)
  );

  const configuredServicesLayer = Layer.mergeAll(
    BetterAuth.layer(config.auth),
    Encryption.layer(config.encryption),
    FileUrls.layer({ baseUrl: uploadsUrl }),
    FetchHttpClient.layer
  );

  const routesLayer = UploadsHosting.$is("Local")(config.uploads)
    ? Layer.merge(httpRoutesLayer, localUploadsRouterLayer)
    : httpRoutesLayer;

  return routesLayer.pipe(
    Layer.provide(applicationServicesLayer),
    Layer.provide(
      HttpRouter.cors({
        allowedOrigins: config.auth.trustedOrigins,
        allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        credentials: true,
      })
    ),
    Layer.provide(runtimeServicesLayer),
    Layer.provide(configuredServicesLayer),
    Layer.provide(databaseServicesLayer),
    Layer.orDie
  );
};
