import { requireMcpAuth } from "@better-auth/mcp";
import {
  AuthorizationError,
  OauthScope,
  oauthScopesSatisfy,
  resolveOauthPermissions,
  UserId,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { Effect, Option, Ref, Result, Schema } from "effect";
import { McpServer } from "effect/ai";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import {
  BetterAuth,
  oauthWorkspaceIdClaim,
  WorkspaceActorResolver,
} from "#auth";

import { mcpToolScopeByName } from "./mcp-operations.ts";

type VerifiedMcpClaims = Parameters<Parameters<typeof requireMcpAuth>[1]>[1];

const OauthAccessTokenClaims = Schema.Struct({
  sub: UserId,
  scope: Schema.optionalKey(Schema.String),
  [oauthWorkspaceIdClaim]: WorkspaceId,
});

const resolveAuthenticatedMcpActor = Effect.fn(
  "McpAuth.resolveAuthenticatedMcpActor"
)(function* (payload: VerifiedMcpClaims) {
  const workspaceActorResolver = yield* WorkspaceActorResolver;

  const claims = yield* Schema.decodeUnknownEffect(OauthAccessTokenClaims)(
    payload
  ).pipe(
    // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire AuthorizationError intentionally omits JWT claim parse internals.
    Effect.mapError(() => new AuthorizationError())
  );

  const workspaceMember = yield* workspaceActorResolver.resolve({
    userId: claims.sub,
    workspaceId: claims[oauthWorkspaceIdClaim],
  });

  return {
    ...workspaceMember,
    grantedPermissions: resolveOauthPermissions(claims.scope ?? ""),
  } satisfies WorkspaceActorShape;
});

const requiredScopeForRequest = (
  headers: HttpServerRequest.HttpServerRequest["headers"]
): OauthScope | undefined => {
  if (headers["mcp-method"] !== "tools/call") {
    return undefined;
  }

  const nameHeader = headers["mcp-name"];

  if (nameHeader === undefined) {
    return undefined;
  }

  const toolName = McpServer.decodeNameHeader(nameHeader);

  return toolName === undefined ? undefined : mcpToolScopeByName[toolName];
};

/**
 * Verifies the OAuth 2.1 access token in-process via Better Auth's `requireMcpAuth`,
 * enforces per-tool OAuth scopes from the `Mcp-Name` header with RFC 6750 `403 insufficient_scope`
 * challenges, and resolves the live active Workspace Member.
 */
export const makeMcpAuthMiddleware = (options?: {
  readonly allowedOrigins?: ReadonlyArray<string>;
}) =>
  HttpRouter.middleware<{
    provides: WorkspaceActor;
  }>()(
    Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;
      const workspaceActorResolver = yield* WorkspaceActorResolver;
      const services = yield* Effect.context<WorkspaceActorResolver>();
      const runPromise = Effect.runPromiseWith(services);

      return (httpEffect) =>
        Effect.gen(function* () {
          const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

          const { origin } = httpServerRequest.headers;

          if (
            origin !== undefined &&
            options?.allowedOrigins !== undefined &&
            !options.allowedOrigins.includes(origin)
          ) {
            return HttpServerResponse.empty({ status: 403 });
          }

          const requestUrl =
            httpServerRequest.source instanceof Request
              ? httpServerRequest.source.url
              : HttpServerRequest.toURL(httpServerRequest).pipe(
                  Option.map((url) => url.toString()),
                  Option.getOrElse(() => httpServerRequest.originalUrl)
                );

          const authHeaders = new Headers();

          for (const [key, value] of Object.entries(
            httpServerRequest.headers
          )) {
            authHeaders.set(key, value);
          }

          const authCheckRequest = new Request(requestUrl, {
            method: httpServerRequest.method,
            headers: authHeaders,
          });

          const requiredScope = requiredScopeForRequest(
            httpServerRequest.headers
          );

          const actorRef = yield* Ref.make<Option.Option<WorkspaceActorShape>>(
            Option.none()
          );

          const authGateResponse = yield* betterAuth.use(async (auth) => {
            const { baseURL } = await auth.$context;

            const requireOptions: Parameters<typeof requireMcpAuth>[2] = {
              resource: new URL("/mcp", baseURL).toString(),
              challengeScopes: ["read"],
              isScopeSatisfied: (scope, grantedScopes) =>
                Schema.is(OauthScope)(scope)
                  ? oauthScopesSatisfy(grantedScopes, scope)
                  : grantedScopes.has(scope),
            };

            if (requiredScope !== undefined) {
              requireOptions.requiredScopes = [requiredScope];
            }

            return await requireMcpAuth(
              auth,
              async (_req, accessTokenClaims) => {
                const resolvedResult = await runPromise(
                  resolveAuthenticatedMcpActor(accessTokenClaims).pipe(
                    Effect.provideService(
                      WorkspaceActorResolver,
                      workspaceActorResolver
                    ),
                    Effect.result
                  )
                );

                if (Result.isFailure(resolvedResult)) {
                  return HttpServerResponse.toWeb(
                    HttpServerResponse.jsonUnsafe(
                      {
                        jsonrpc: "2.0",
                        id: null,
                        error: {
                          code: -32_001,
                          message:
                            "Access to the authorized Workspace was denied.",
                        },
                      },
                      { status: 403 }
                    )
                  );
                }

                await runPromise(
                  Ref.set(actorRef, Option.some(resolvedResult.success))
                );

                return HttpServerResponse.toWeb(HttpServerResponse.empty());
              },
              requireOptions
            )(authCheckRequest);
          });

          return yield* Option.match(yield* Ref.get(actorRef), {
            onNone: () =>
              Effect.succeed(HttpServerResponse.fromWeb(authGateResponse)),
            onSome: (actor) =>
              httpEffect.pipe(Effect.provideService(WorkspaceActor, actor)),
          });
        });
    })
  );
