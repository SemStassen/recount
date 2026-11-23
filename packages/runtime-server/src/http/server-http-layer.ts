import type { DatabaseOptions } from "@recount/db";
import { Database, transactionPgLayer, PgPool } from "@recount/db";
import { AppRpcs, DesktopVersion } from "@recount/protocol/rpc";
import { Layer, Schema } from "effect";
import { FetchHttpClient, HttpMiddleware, HttpRouter } from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { FileUrls } from "#capabilities/file";

import { BetterAuth, WorkspaceActorResolver } from "../auth/index.ts";
import type { BetterAuthOptions } from "../auth/index.ts";
import { Encryption } from "../encryption/encryption.ts";
import type { EncryptionOptions } from "../encryption/encryption.ts";
import { appRpcHandlersLayer } from "../rpc/app-rpc-handlers.ts";
import { sessionRpcMiddlewareLayer } from "../rpc/middleware/session.ts";
import { desktopVersionMiddleware } from "./desktop-version-gate.ts";
import { serverErrorReporterLayer } from "./error-reporter.ts";
import { betterAuthRouterLayer } from "./routes/better-auth.ts";
import { healthRouterLayer } from "./routes/health.ts";
import { localUploadsRouterLayer } from "./routes/local-uploads.ts";

/**
 * The oldest desktop build the server serves. Raise it after a release that older builds cannot
 * follow, or to retire a faulty build. A server deploy applies it; no desktop release is needed.
 */
const minimumDesktopVersion = DesktopVersion.make("0.1.0");

const rpcRoutesLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof AppRpcs>>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(desktopVersionMiddleware(minimumDesktopVersion).layer),
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(Layer.merge(appRpcHandlersLayer, sessionRpcMiddlewareLayer))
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
  serverErrorReporterLayer,
  WorkspaceActorResolver.layer
);

/** Where uploaded files are served: by the API itself at a path, or by a domain of the bucket. */
export const UploadsHosting = Schema.TaggedUnion({
  Local: {
    apiUrl: Schema.String,
    path: Schema.TemplateLiteral(["/", Schema.String]),
  },
  Domain: { url: Schema.String },
});

export type UploadsHosting = typeof UploadsHosting.Type;

interface ServerHttpConfig {
  readonly db: DatabaseOptions;
  readonly auth: BetterAuthOptions;
  readonly encryption: EncryptionOptions;
  readonly uploads: UploadsHosting;
}

/** The whole HTTP server. The host builds it for each invocation, so its pools live in that scope. */
export const serverHttpLayer = (config: ServerHttpConfig) => {
  const uploadsUrl = UploadsHosting.match(config.uploads, {
    Local: ({ apiUrl, path }) => `${apiUrl}${path}`,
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

  const routesLayer = UploadsHosting.match(config.uploads, {
    Local: ({ path }) =>
      Layer.merge(httpRoutesLayer, localUploadsRouterLayer(path)),
    Domain: () => httpRoutesLayer,
  });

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
