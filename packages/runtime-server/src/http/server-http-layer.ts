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
  HttpMiddleware,
  HttpRouter,
  HttpServerRequest,
} from "effect/http";
import { RpcSerialization, RpcServer } from "effect/rpc";
import type { RpcGroup } from "effect/rpc";

import { BetterAuth, WorkspaceMemberResolver } from "#auth";
import type { BetterAuthOptions } from "#auth";
import { LinearApiClient } from "#capabilities/connector/adapters";
import { FileUrls } from "#capabilities/file";
import { Encryption } from "#encryption";
import type { EncryptionOptions } from "#encryption";
import { appRpcHandlersLayer } from "#rpc";
import { SessionAuthentication } from "#rpc/session-authentication";

import { desktopVersionMiddleware } from "./desktop-version-middleware.ts";
import { betterAuthRouterLayer } from "./routes/better-auth.ts";
import { healthRouterLayer } from "./routes/health.ts";
import { localUploadsRouterLayer } from "./routes/local-uploads.ts";
import { wellKnownRouterLayer } from "./routes/well-known.ts";
import {
  applicationServicesLayer,
  externalCors,
  runtimeServicesLayer,
} from "./server-services.ts";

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
  Layer.provide(
    appRpcHandlersLayer.pipe(Layer.provide(SessionAuthentication.layer))
  )
);

const httpRoutesLayer = Layer.mergeAll(
  rpcRoutesLayer,
  betterAuthRouterLayer,
  wellKnownRouterLayer,
  healthRouterLayer
);

/** Where uploaded files are served: by the API itself at a path, or by a domain of the bucket. */
export const UploadsHosting = Schema.TaggedUnion({
  Local: { path: Schema.TemplateLiteral(["/", Schema.String]) },
  Domain: { url: Schema.String },
});

export type UploadsHosting = typeof UploadsHosting.Type;

interface ServerHttpConfig {
  readonly db: DatabaseOptions;
  readonly auth: BetterAuthOptions;
  readonly encryption: EncryptionOptions;
  readonly uploads: UploadsHosting;
}

const pathAwareCorsLayer = (trustedOrigins: ReadonlyArray<string>) => {
  const cookieAppCors = HttpMiddleware.cors({
    allowedOrigins: trustedOrigins,
    allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  });

  return HttpRouter.middleware(
    (httpApp) => {
      const externalApp = externalCors(httpApp);
      const cookieApp = cookieAppCors(httpApp);

      return Effect.flatMap(HttpServerRequest.HttpServerRequest, (request) => {
        const isDiscoveryRoute = HttpServerRequest.toURL(request).pipe(
          Option.exists(({ pathname }) => pathname.startsWith("/.well-known/"))
        );

        return isDiscoveryRoute ? externalApp : cookieApp;
      });
    },
    { global: true }
  );
};

/** The whole HTTP server of the API. The host builds it for each invocation, so its pools live in that scope. */
export const serverHttpLayer = (config: ServerHttpConfig) => {
  const uploadsUrl = UploadsHosting.match(config.uploads, {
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
    WorkspaceMemberResolver.layer
  ).pipe(Layer.provideMerge(databaseLayer));

  const configuredServicesLayer = Layer.mergeAll(
    BetterAuth.layer(config.auth),
    Encryption.layer(config.encryption),
    FileUrls.layer({ baseUrl: uploadsUrl }),
    LinearApiClient.layer
  ).pipe(Layer.provideMerge(FetchHttpClient.layer));

  const routesLayer = UploadsHosting.match(config.uploads, {
    Local: ({ path }) =>
      Layer.merge(httpRoutesLayer, localUploadsRouterLayer(path)),
    Domain: () => httpRoutesLayer,
  });

  return routesLayer.pipe(
    Layer.provide(applicationServicesLayer),
    Layer.provide(pathAwareCorsLayer(config.auth.trustedOrigins)),
    Layer.provide(runtimeServicesLayer),
    Layer.provide(configuredServicesLayer),
    Layer.provide(databaseServicesLayer),
    Layer.orDie
  );
};
