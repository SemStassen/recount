import type { DatabaseOptions } from "@recount/db";
import {
  afterCommitPgLayer,
  Database,
  transactionPgLayer,
  PgPool,
} from "@recount/db";
import { SemVersion } from "@recount/kernel";
import { AppRpcs } from "@recount/protocol/rpc";
import { Effect, Layer, Option, Schema } from "effect";
import {
  FetchHttpClient,
  Headers,
  HttpMiddleware,
  HttpRouter,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { BetterAuth, WorkspaceActorResolver } from "#auth";
import type { AuthOptions } from "#auth";
import { LinearApiClient } from "#capabilities/connector/adapters";
import { FileUrls } from "#capabilities/file";
import { Encryption } from "#encryption";
import type { EncryptionOptions } from "#encryption";
import { statelessCapabilitiesLayer } from "#execution";
import { makeMcpRouterLayer } from "#mcp";
import { appRpcHandlersLayer } from "#rpc";
import { sessionRpcMiddlewareLayer } from "#rpc/session";

import { desktopVersionMiddleware } from "./desktop-version-middleware.ts";
import { serverErrorReporterLayer } from "./error-reporter.ts";
import { betterAuthRouterLayer } from "./routes/better-auth.ts";
import { healthRouterLayer } from "./routes/health.ts";
import { localFilesRouterLayer } from "./routes/local-files.ts";
import { wellKnownRouterLayer } from "./routes/well-known.ts";

/**
 * The oldest desktop build the server serves. Raise it after a release that older builds cannot
 * follow, or to retire a faulty build. A server deploy applies it; no desktop release is needed.
 */
const minimumDesktopVersion = SemVersion.make({ major: 0, minor: 1, patch: 0 });

const rpcRoutesLayer = RpcServer.layerHttp<RpcGroup.Rpcs<typeof AppRpcs>>({
  group: AppRpcs,
  path: "/rpc",
  protocol: "http",
}).pipe(
  Layer.provide(desktopVersionMiddleware(minimumDesktopVersion).layer),
  Layer.provide(RpcSerialization.layerNdjson),
  Layer.provide(Layer.merge(appRpcHandlersLayer, sessionRpcMiddlewareLayer))
);

const httpRoutesLayer = (allowedOrigins: ReadonlyArray<string>) =>
  Layer.mergeAll(
    rpcRoutesLayer,
    makeMcpRouterLayer({ allowedOrigins }),
    betterAuthRouterLayer,
    wellKnownRouterLayer,
    healthRouterLayer
  );

const runtimeServicesLayer = Layer.succeed(
  HttpMiddleware.TracerDisabledWhen,
  (request) => request.method === "OPTIONS"
);

const applicationServicesLayer = Layer.mergeAll(
  serverErrorReporterLayer,
  statelessCapabilitiesLayer
);

/** Where Files are served: by the API itself at a path, or by a domain of the bucket. */
export const FilesHosting = Schema.TaggedUnion({
  Local: { path: Schema.TemplateLiteral(["/", Schema.String]) },
  Domain: { url: Schema.String },
});

export type FilesHosting = typeof FilesHosting.Type;

interface ServerHttpConfig {
  readonly db: DatabaseOptions;
  readonly auth: AuthOptions;
  readonly encryption: EncryptionOptions;
  readonly files: FilesHosting;
}

const pathAwareCorsLayer = (trustedOrigins: ReadonlyArray<string>) => {
  const wellKnownCors = HttpMiddleware.cors({
    allowedOrigins: ["*"],
    allowedMethods: ["GET", "HEAD", "OPTIONS"],
    credentials: false,
  });

  const mcpCors = HttpMiddleware.cors({
    allowedOrigins: trustedOrigins,
    allowedMethods: ["GET", "HEAD", "POST", "OPTIONS"],
    exposedHeaders: ["WWW-Authenticate"],
    credentials: false,
  });

  const cookieAppCors = HttpMiddleware.cors({
    allowedOrigins: trustedOrigins,
    allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  });

  return HttpRouter.middleware(
    (httpApp) => {
      const wellKnownApp = wellKnownCors(httpApp);
      const mcpApp = mcpCors(httpApp);
      const cookieApp = cookieAppCors(httpApp);

      return Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => {
        const pathname = HttpServerRequest.toURL(request).pipe(
          Option.map((url) => url.pathname),
          Option.getOrElse(() => "")
        );

        if (pathname.startsWith("/.well-known/")) {
          return wellKnownApp;
        }

        if (pathname === "/mcp") {
          return mcpApp;
        }

        return cookieApp;
      });
    },
    { global: true }
  );
};

const securityHeadersLayer = HttpRouter.middleware(
  (httpApp) =>
    Effect.map(httpApp, (response) => {
      const secured = HttpServerResponse.setHeaders(response, {
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "no-referrer",
      });

      return Headers.has(secured.headers, "cache-control")
        ? secured
        : HttpServerResponse.setHeader(secured, "cache-control", "no-store");
    }),
  { global: true }
);

/** The whole HTTP server. The host builds it for each invocation, so its pools live in that scope. */
export const serverHttpLayer = (config: ServerHttpConfig) => {
  const filesUrl = FilesHosting.match(config.files, {
    Local: ({ path }) => `${config.auth.baseUrl}${path}`,
    Domain: ({ url }) => url,
  });

  const databaseLayer = Layer.merge(
    Database.layer(config.db),
    PgPool.layer(config.db)
  );

  const databaseServicesLayer = Layer.mergeAll(
    transactionPgLayer,
    afterCommitPgLayer,
    WorkspaceActorResolver.layer
  ).pipe(Layer.provideMerge(databaseLayer));

  const configuredServicesLayer = Layer.mergeAll(
    BetterAuth.layer(config.auth),
    Encryption.layer(config.encryption),
    FileUrls.layer({ baseUrl: filesUrl }),
    LinearApiClient.layer
  ).pipe(Layer.provideMerge(FetchHttpClient.layer));

  const baseRoutesLayer = httpRoutesLayer(config.auth.trustedOrigins);

  const routesLayer = FilesHosting.match(config.files, {
    Local: ({ path }) =>
      Layer.merge(baseRoutesLayer, localFilesRouterLayer(path)),
    Domain: () => baseRoutesLayer,
  });

  return routesLayer.pipe(
    Layer.provide(applicationServicesLayer),
    Layer.provide(securityHeadersLayer),
    Layer.provide(pathAwareCorsLayer(config.auth.trustedOrigins)),
    Layer.provide(runtimeServicesLayer),
    Layer.provide(configuredServicesLayer),
    Layer.provide(databaseServicesLayer),
    Layer.orDie
  );
};
