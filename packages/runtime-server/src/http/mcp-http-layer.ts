import type { DatabaseOptions } from "@recount/db";
import { afterCommitPgLayer, Database, transactionPgLayer } from "@recount/db";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";
import { FetchHttpClient, HttpRouter } from "effect/http";

import { McpResourceServer, WorkspaceMemberResolver } from "#auth";
import type { McpResourceServerOptions } from "#auth";
import { LinearApiClient } from "#capabilities/connector/adapters";
import { Encryption } from "#encryption";
import { FileStorage } from "#file-storage";
import { RateLimits } from "#rate-limits";

import { mcpRouterLayer } from "../mcp/mcp-router.ts";
import { oauthProtectedResourceRouterLayer } from "./routes/oauth-protected-resource.ts";
import {
  applicationServicesLayer,
  externalCors,
  runtimeServicesLayer,
} from "./server-services.ts";

interface McpHttpConfig {
  readonly db: DatabaseOptions;
  readonly resourceServer: McpResourceServerOptions;
}

const refuse = (port: string) =>
  Effect.die(new Error(`The MCP server has no ${port}.`));

// Workspace execution builds every Operation, so it needs these ports. No MCP
// Operation sends mail, stores files, reads Integration credentials or takes
// an API rate limit, so the MCP host supplies none of them.
const apiOnlyPortsLayer = Layer.mergeAll(
  Layer.succeed(
    Mailer,
    Mailer.of({
      sendSignInOtp: () => refuse("Mailer"),
      sendEmailVerificationOtp: () => refuse("Mailer"),
      sendPasswordResetOtp: () => refuse("Mailer"),
      sendWorkspaceInvitation: () => refuse("Mailer"),
      sendWorkspaceMemberSuspended: () => refuse("Mailer"),
      sendSupportMessage: () => refuse("Mailer"),
    })
  ),
  Layer.succeed(
    Encryption,
    Encryption.of({
      encrypt: () => refuse("Encryption"),
      decrypt: () => refuse("Encryption"),
    })
  ),
  Layer.succeed(
    FileStorage,
    FileStorage.of({
      createSignedUploadUrl: () => refuse("FileStorage"),
      get: () => refuse("FileStorage"),
    })
  ),
  Layer.succeed(
    RateLimits,
    RateLimits.of({ allows: () => refuse("RateLimits") })
  )
);

/** The whole HTTP server of MCP. The host builds it for each invocation, so its pool lives in that scope. */
export const mcpHttpLayer = (config: McpHttpConfig) => {
  const databaseServicesLayer = Layer.mergeAll(
    transactionPgLayer,
    afterCommitPgLayer,
    WorkspaceMemberResolver.layer
  ).pipe(Layer.provideMerge(Database.layer(config.db)));

  return Layer.merge(mcpRouterLayer, oauthProtectedResourceRouterLayer).pipe(
    Layer.provide(applicationServicesLayer),
    Layer.provide(HttpRouter.middleware(externalCors, { global: true })),
    Layer.provide(runtimeServicesLayer),
    Layer.provide(McpResourceServer.layer(config.resourceServer)),
    Layer.provide(
      LinearApiClient.layer.pipe(Layer.provideMerge(FetchHttpClient.layer))
    ),
    Layer.provide(apiOnlyPortsLayer),
    Layer.provide(databaseServicesLayer),
    Layer.orDie
  );
};
