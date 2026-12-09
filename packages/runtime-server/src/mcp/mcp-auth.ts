import { requireMcpAuth } from "@better-auth/mcp";
import {
  oauthScopesSatisfy,
  parseOauthScopes,
  resolveOauthPermissions,
  UserId,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
import type { OauthScope, WorkspaceActorShape } from "@recount/kernel";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { Effect, Option, Result, Schema } from "effect";
import { McpSchema, McpServer } from "effect/ai";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import {
  BetterAuth,
  oauthWorkspaceIdClaim,
  WorkspaceActorResolver,
} from "#auth";

import { getVisibleMcpTool } from "./mcp-tool-definitions.ts";

const OauthAccessTokenClaims = Schema.Struct({
  sub: UserId,
  scope: Schema.optionalKey(Schema.String),
  [oauthWorkspaceIdClaim]: WorkspaceId,
});

const resolveAuthenticatedMcpActor = Effect.fn(
  "McpAuth.resolveAuthenticatedMcpActor"
)(function* (claims: typeof OauthAccessTokenClaims.Type) {
  const workspaceActorResolver = yield* WorkspaceActorResolver;

  const workspaceActor = yield* workspaceActorResolver.resolve({
    userId: claims.sub,
    workspaceId: claims[oauthWorkspaceIdClaim],
  });

  const scopes = parseOauthScopes(claims.scope ?? "");

  return {
    workspaceActor: WorkspaceActor.of({
      ...workspaceActor,
      grantedPermissions: resolveOauthPermissions(scopes),
    }),
    scopes,
  };
});

const requiredScopeForRequest = (
  headers: HttpServerRequest.HttpServerRequest["headers"],
  workspaceActor: WorkspaceActorShape
): OauthScope | undefined => {
  if (headers["mcp-method"] !== McpSchema.CallTool._tag) {
    return undefined;
  }

  const nameHeader = headers["mcp-name"];

  if (nameHeader === undefined) {
    return undefined;
  }

  const toolName = McpServer.decodeNameHeader(nameHeader);

  if (toolName === undefined) {
    return undefined;
  }

  return getVisibleMcpTool(toolName, workspaceActor.role).pipe(
    Option.map((tool) => tool.scope),
    Option.getOrUndefined
  );
};

export const mcpAuthMiddlewareLayer = (allowedOrigins: ReadonlyArray<string>) =>
  HttpRouter.middleware<{
    provides: WorkspaceActor;
  }>()(
    Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;
      const services = yield* Effect.context<WorkspaceActorResolver>();
      const runPromise = Effect.runPromiseWith(services);

      const authenticateMcpRequest = Effect.fnUntraced(function* (
        httpServerRequest: HttpServerRequest.HttpServerRequest
      ) {
        const requestUrl =
          httpServerRequest.source instanceof Request
            ? httpServerRequest.source.url
            : HttpServerRequest.toURL(httpServerRequest).pipe(
                Option.map((url) => url.toString()),
                Option.getOrElse(() => httpServerRequest.originalUrl)
              );

        const authCheckRequest = new Request(requestUrl, {
          method: httpServerRequest.method,
          headers: new Headers(httpServerRequest.headers),
        });

        let authenticatedActor: WorkspaceActorShape | undefined;

        const response = yield* betterAuth.use(async (auth) => {
          const { baseURL } = await auth.$context;

          return await requireMcpAuth(
            auth,
            async (_req, accessTokenClaims) => {
              const resolvedResult = await runPromise(
                Schema.decodeUnknownEffect(OauthAccessTokenClaims)(
                  accessTokenClaims
                ).pipe(
                  Effect.flatMap(resolveAuthenticatedMcpActor),
                  Effect.result
                )
              );

              if (Result.isFailure(resolvedResult)) {
                return new Response(null, { status: 403 });
              }

              const requiredScope = requiredScopeForRequest(
                httpServerRequest.headers,
                resolvedResult.success.workspaceActor
              );

              if (
                requiredScope !== undefined &&
                !oauthScopesSatisfy(
                  resolvedResult.success.scopes,
                  requiredScope
                )
              ) {
                throw createInsufficientScopeError([requiredScope]);
              }

              authenticatedActor = resolvedResult.success.workspaceActor;

              return new Response(null);
            },
            {
              resource: new URL("/mcp", baseURL).toString(),
              challengeScopes: ["read"],
            }
          )(authCheckRequest);
        });

        return authenticatedActor === undefined
          ? Result.fail(HttpServerResponse.fromWeb(response))
          : Result.succeed(authenticatedActor);
      });

      return (httpEffect) =>
        Effect.gen(function* () {
          const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
          const { origin } = httpServerRequest.headers;

          if (origin !== undefined && !allowedOrigins.includes(origin)) {
            return HttpServerResponse.empty({ status: 403 });
          }

          const authentication =
            yield* authenticateMcpRequest(httpServerRequest);

          return yield* Result.match(authentication, {
            onFailure: Effect.succeed,
            onSuccess: (workspaceActor) =>
              httpEffect.pipe(
                Effect.provideService(WorkspaceActor, workspaceActor)
              ),
          });
        });
    })
  ).layer;
