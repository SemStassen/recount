import type { DatabaseOptions } from "@recount/db";
import {
  afterCommitPgLayer,
  Database,
  transactionPgLayer,
  PgPool,
} from "@recount/db";
import { Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";

import {
  BetterAuth,
  OauthAccessTokenVerifier,
  OauthConsentResolver,
  WorkspaceMemberResolver,
} from "#auth";
import type { BetterAuthOptions } from "#auth";
import { LinearApiClient } from "#capabilities/connector/adapters";
import { FileUrls } from "#capabilities/file";
import { Encryption } from "#encryption";
import type { EncryptionOptions } from "#encryption";

import { betterAuthRouterLayer } from "./routes/better-auth.ts";
import { healthRouterLayer } from "./routes/health.ts";
import { localUploadsRouterLayer } from "./routes/local-uploads.ts";
import { rpcRouterLayer } from "./routes/rpc.ts";
import { wellKnownRouterLayer } from "./routes/well-known.ts";
import {
  applicationServicesLayer,
  runtimeServicesLayer,
} from "./server-services.ts";

const httpRoutesLayer = Layer.mergeAll(
  rpcRouterLayer,
  betterAuthRouterLayer,
  wellKnownRouterLayer,
  healthRouterLayer
);

/** Where uploaded files are served: by the core itself at a path, or by a domain of the bucket. */
export const UploadsHosting = Schema.TaggedUnion({
  Local: { path: Schema.TemplateLiteral(["/", Schema.String]) },
  Domain: { url: Schema.String },
});

export type UploadsHosting = typeof UploadsHosting.Type;

interface CoreHttpConfig {
  readonly db: DatabaseOptions;
  readonly auth: BetterAuthOptions;
  readonly encryption: EncryptionOptions;
  readonly uploads: UploadsHosting;
}

/** The whole HTTP server of the core. It applies no CORS, because only hosts call it. The host builds it for each invocation, so its pools live in that scope. */
export const coreHttpLayer = (config: CoreHttpConfig) => {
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
    WorkspaceMemberResolver.layer,
    OauthConsentResolver.layer
  ).pipe(Layer.provideMerge(databaseLayer));

  const configuredServicesLayer = Layer.mergeAll(
    OauthAccessTokenVerifier.layer(config.auth).pipe(
      Layer.provideMerge(BetterAuth.layer(config.auth))
    ),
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
    Layer.provide(runtimeServicesLayer),
    Layer.provide(configuredServicesLayer),
    Layer.provide(databaseServicesLayer),
    Layer.orDie
  );
};
