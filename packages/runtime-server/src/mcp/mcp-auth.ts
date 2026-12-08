import { requireMcpAuth } from "@better-auth/mcp";
import {
  AuthorizationError,
  oauthScopesSatisfy,
  parseOauthScopes,
  resolveOauthPermissions,
  UserId,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { createInsufficientScopeError } from "better-auth/oauth2";
import { Effect, Option, Ref, Result, Schema } from "effect";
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

const ToolCallBody = Schema.Struct({
  method: Schema.Literal("tools/call"),
  params: Schema.Struct({
    name: Schema.String,
  }),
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

  const rawScopes = claims.scope ?? "";

  return {
    actor: {
      ...workspaceMember,
      grantedPermissions: resolveOauthPermissions(rawScopes),
    } satisfies WorkspaceActorShape,
    grantedScopes: parseOauthScopes(rawScopes),
  };
});

/**
 * Verifies the OAuth 2.1 access token in-process via Better Auth's `requireMcpAuth`,
 * resolves the live Workspace Member, and enforces per-tool OAuth scopes with RFC 6750
 * `403 insufficient_scope` challenges so MCP clients can step up authorization.
 */
export const mcpAuthMiddleware = HttpRouter.middleware<{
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

        const requestUrl = HttpServerRequest.toURL(httpServerRequest).pipe(
          Option.map((url) => url.toString()),
          Option.getOrElse(() => httpServerRequest.url)
        );

        const authHeaders = new globalThis.Headers();

        for (const [key, value] of Object.entries(httpServerRequest.headers)) {
          authHeaders.set(key, value);
        }

        const authCheckRequest = new globalThis.Request(requestUrl, {
          method: httpServerRequest.method,
          headers: authHeaders,
        });

        const requestBodyText = yield* httpServerRequest.text.pipe(
          Effect.option
        );

        const maybeToolCall = requestBodyText.pipe(
          Option.flatMap(
            Schema.decodeOption(Schema.fromJsonString(ToolCallBody))
          )
        );

        const actorRef = yield* Ref.make<Option.Option<WorkspaceActorShape>>(
          Option.none()
        );

        const authGateResponse = yield* betterAuth.use(async (auth) => {
          const { baseURL } = await auth.$context;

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

              const { actor, grantedScopes } = resolvedResult.success;

              if (Option.isSome(maybeToolCall)) {
                const requiredScope =
                  mcpToolScopeByName[maybeToolCall.value.params.name];

                if (
                  requiredScope !== undefined &&
                  !oauthScopesSatisfy(grantedScopes, requiredScope)
                ) {
                  throw createInsufficientScopeError([requiredScope]);
                }
              }

              await runPromise(Ref.set(actorRef, Option.some(actor)));

              return HttpServerResponse.toWeb(HttpServerResponse.empty());
            },
            {
              resource: new URL("/mcp", baseURL).toString(),
              challengeScopes: ["read"],
            }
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
