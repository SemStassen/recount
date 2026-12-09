import { requireMcpAuth } from "@better-auth/mcp";
import type { RequireMcpAuthOptions } from "@better-auth/mcp";
import {
  AuthorizationError,
  oauthScopesSatisfy,
  resolveOauthPermissions,
  UserId,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
import type { OauthScope, WorkspaceActorShape } from "@recount/kernel";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { Effect, Option, Ref, Result, Schema } from "effect";
import { McpServer } from "effect/ai";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import {
  BetterAuth,
  oauthWorkspaceIdClaim,
  WorkspaceActorResolver,
} from "#auth";

import { isMcpToolVisible, mcpToolScope } from "./mcp-tool-definitions.ts";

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

  const workspaceActor = yield* workspaceActorResolver.resolve({
    userId: claims.sub,
    workspaceId: claims[oauthWorkspaceIdClaim],
  });

  return {
    workspaceActor: {
      ...workspaceActor,
      grantedPermissions: resolveOauthPermissions(claims.scope ?? ""),
    } satisfies WorkspaceActorShape,
    scopes: (claims.scope ?? "").split(" "),
  };
});

const requiredScopeForRequest = (
  headers: HttpServerRequest.HttpServerRequest["headers"],
  workspaceActor: WorkspaceActorShape
): OauthScope | undefined => {
  if (headers["mcp-method"] !== "tools/call") {
    return undefined;
  }

  const nameHeader = headers["mcp-name"];

  if (nameHeader === undefined) {
    return undefined;
  }

  const toolName = McpServer.decodeNameHeader(nameHeader);

  if (
    toolName === undefined ||
    !isMcpToolVisible(toolName, workspaceActor.role)
  ) {
    return undefined;
  }

  return mcpToolScope(toolName);
};

export const mcpAuthMiddlewareLayer = (allowedOrigins: ReadonlyArray<string>) =>
  HttpRouter.middleware<{
    provides: WorkspaceActor;
  }>()(
    Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;
      const services = yield* Effect.context<WorkspaceActorResolver>();
      const runPromise = Effect.runPromiseWith(services);

      return (httpEffect) =>
        Effect.gen(function* () {
          const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

          const { origin } = httpServerRequest.headers;

          if (origin !== undefined && !allowedOrigins.includes(origin)) {
            return HttpServerResponse.empty({ status: 403 });
          }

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

          const actorRef = yield* Ref.make<Option.Option<WorkspaceActorShape>>(
            Option.none()
          );

          const authGateResponse = yield* betterAuth.use(async (auth) => {
            const { baseURL } = await auth.$context;

            const requireOptions: RequireMcpAuthOptions = {
              resource: new URL("/mcp", baseURL).toString(),
              challengeScopes: ["read"],
            };

            return await requireMcpAuth(
              auth,
              async (_req, accessTokenClaims) => {
                const resolvedResult = await runPromise(
                  resolveAuthenticatedMcpActor(accessTokenClaims).pipe(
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

                await runPromise(
                  Ref.set(
                    actorRef,
                    Option.some(resolvedResult.success.workspaceActor)
                  )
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
  ).layer;
