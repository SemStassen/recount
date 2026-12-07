import { createMcpProtectedRequestHandler } from "@better-auth/mcp";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { OauthScope } from "@recount/kernel";
import {
  mcpResourceUrl,
  oauthIssuer,
  oauthWorkspaceIdClaim,
} from "@recount/protocol/oauth";
import type { McpResource } from "@recount/protocol/oauth";
import { createInsufficientScopeError } from "better-auth/oauth2";
import type { verifyAccessTokenRequest } from "better-auth/oauth2";
import { Cause, Context, Effect, Exit, Layer, Option, Schema } from "effect";

import { HttpOrigin } from "./better-auth.ts";

const McpResourceServerOptions = Schema.Struct({
  mcpOrigin: HttpOrigin,
  apiOrigin: HttpOrigin,
});

export type McpResourceServerOptions = typeof McpResourceServerOptions.Encoded;

export type McpVerifiedClaims = Awaited<
  ReturnType<typeof verifyAccessTokenRequest>
>;

/** RFC 6750 names a missing scope `insufficient_scope`, and recommends 403 with the needed scopes: https://datatracker.ietf.org/doc/html/rfc6750#section-3.1 */
export class McpInsufficientScopeError extends Schema.TaggedError<McpInsufficientScopeError>()(
  "mcp/InsufficientScopeError",
  {
    requiredScopes: Schema.Array(OauthScope),
  }
) {}

/** The MCP server as an OAuth resource server. It verifies the access tokens that the API's authorization server issues. */
export class McpResourceServer extends Context.Service<McpResourceServer>()(
  "@recount/runtime-server/McpResourceServer",
  {
    make: Effect.fnUntraced(function* (options: McpResourceServerOptions) {
      const config = yield* Schema.decodeEffect(McpResourceServerOptions)(
        options
      ).pipe(Effect.orDie);

      const issuer = oauthIssuer(config.apiOrigin);
      const resourceClient = oauthProviderResourceClient().getActions();

      return {
        protectedResourceMetadata: Effect.fn(
          "McpResourceServer.protectedResourceMetadata"
        )(function* (mcpResource: McpResource) {
          return yield* Effect.promise(
            async () =>
              await resourceClient.getProtectedResourceMetadata(
                {
                  resource: mcpResourceUrl(config.mcpOrigin, mcpResource),
                  authorization_servers: [issuer],
                  bearer_methods_supported: ["header"],
                  scopes_supported: [...mcpResource.oauthScopes],
                },
                { externalScopes: [...OauthScope.literals] }
              )
          );
        }),
        protectMcpRequest: Effect.fn("McpResourceServer.protectMcpRequest")(
          function* <R>(
            request: globalThis.Request,
            mcpResource: McpResource,
            handler: (
              req: globalThis.Request,
              claims: McpVerifiedClaims
            ) => Effect.Effect<
              globalThis.Response,
              McpInsufficientScopeError,
              R
            >,
            challengeScopes: ReadonlyArray<OauthScope>
          ): Effect.fn.Return<globalThis.Response, never, R> {
            const handlerServices = yield* Effect.context<R>();
            const runHandlerExit = Effect.runPromiseExitWith(handlerServices);

            const protectedHandler = createMcpProtectedRequestHandler(
              {
                issuer,
                audience: mcpResourceUrl(config.mcpOrigin, mcpResource),
                jwksUrl: `${issuer}/jwks`,
                jwtVerifyOptions: {
                  requiredClaims: [
                    "azp",
                    "sub",
                    "client_id",
                    oauthWorkspaceIdClaim,
                  ],
                },
                challengeScopes: [...challengeScopes],
              },
              async (req, claims) => {
                const exit = await runHandlerExit(handler(req, claims));

                return Exit.match(exit, {
                  onSuccess: (response) => response,
                  onFailure: (cause) =>
                    Option.match(Cause.findErrorOption(cause), {
                      onSome: (scopeError) => {
                        throw createInsufficientScopeError(
                          scopeError.requiredScopes
                        );
                      },
                      onNone: () => {
                        throw Cause.squash(cause);
                      },
                    }),
                });
              }
            );

            return yield* Effect.promise(
              async () => await protectedHandler(request)
            );
          }
        ),
      };
    }),
  }
) {
  static readonly layer = (options: McpResourceServerOptions) =>
    Layer.effect(McpResourceServer, McpResourceServer.make(options));
}
