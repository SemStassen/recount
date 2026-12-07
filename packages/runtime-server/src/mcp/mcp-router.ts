import { WorkspaceActor } from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { mcpResources } from "@recount/protocol/oauth";
import type { McpResource } from "@recount/protocol/oauth";
import { Effect, Layer, Option, Ref, Result, Schema } from "effect";
import { McpProtocol, McpServer } from "effect/ai";
import {
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import {
  McpInsufficientScopeError,
  McpResourceServer,
  WorkspaceMemberResolver,
} from "#auth";

import { hasOauthScope, resolveAuthenticatedMcpActor } from "./mcp-auth.ts";
import {
  McpToolName,
  mcpToolOauthScope,
  mcpToolsRegistrationsLayer,
} from "./mcp-tools.ts";
import { RequestedMcpResource } from "./requested-mcp-resource.ts";

const ToolCallBody = Schema.Struct({
  method: Schema.Literal("tools/call"),
  params: Schema.Struct({
    name: McpToolName,
  }),
});

/** MCP answers an invalid token with 401, and a missing scope or permission with 403: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#error-handling */
const makeMcpAuthMiddleware = (mcpResource: McpResource) =>
  HttpRouter.middleware<{
    provides: WorkspaceActor | RequestedMcpResource;
  }>()(
    Effect.gen(function* () {
      const mcpResourceServer = yield* McpResourceServer;
      const workspaceMemberResolver = yield* WorkspaceMemberResolver;

      return (httpEffect) =>
        Effect.gen(function* () {
          const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;

          const webRequest = yield* HttpServerRequest.toWeb(
            httpServerRequest
          ).pipe(
            Effect.mapError(
              (reason) => new HttpServerError.HttpServerError({ reason })
            )
          );

          const actorRef = yield* Ref.make<Option.Option<WorkspaceActorShape>>(
            Option.none()
          );

          const authGateResponse = yield* mcpResourceServer.protectMcpRequest(
            webRequest,
            mcpResource,
            Effect.fnUntraced(function* (req, accessTokenClaims) {
              const actorResult = yield* resolveAuthenticatedMcpActor(
                accessTokenClaims,
                mcpResource
              ).pipe(
                Effect.provideService(
                  WorkspaceMemberResolver,
                  workspaceMemberResolver
                ),
                Effect.result
              );

              if (Result.isFailure(actorResult)) {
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

              const actor = actorResult.success;

              const maybeToolCall = yield* HttpServerRequest.fromWeb(
                req.clone()
              ).text.pipe(
                Effect.option,
                Effect.map(
                  Option.flatMap(
                    Schema.decodeOption(Schema.fromJsonString(ToolCallBody))
                  )
                )
              );

              if (
                Option.isSome(maybeToolCall) &&
                !hasOauthScope(actor, mcpToolOauthScope)
              ) {
                return yield* new McpInsufficientScopeError({
                  requiredScopes: [mcpToolOauthScope],
                });
              }

              yield* Ref.set(actorRef, Option.some(actor));

              return HttpServerResponse.toWeb(HttpServerResponse.empty());
            }),
            ["read"]
          );

          return yield* Option.match(yield* Ref.get(actorRef), {
            onNone: () =>
              Effect.succeed(HttpServerResponse.fromWeb(authGateResponse)),
            onSome: (actor) =>
              httpEffect.pipe(
                Effect.provideService(WorkspaceActor, actor),
                Effect.provideService(RequestedMcpResource, mcpResource)
              ),
          });
        });
    })
  );

const makeMcpRouterLayer = (mcpResource: McpResource) =>
  McpServer.layerHttpRequestScoped({
    name: "recount",
    version: "0.1.0",
    path: mcpResource.path,
    protocols: [McpProtocol.v2026_07_28],
    registrations: mcpToolsRegistrationsLayer,
  }).pipe(Layer.provide(makeMcpAuthMiddleware(mcpResource).layer));

export const mcpRouterLayer = Layer.mergeAll(
  makeMcpRouterLayer(mcpResources.mcp),
  makeMcpRouterLayer(mcpResources.readonlyMcp)
);
