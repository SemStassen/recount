import { actorHasPermission, WorkspaceActor } from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { Effect, Layer, Option, Ref, Result, Schema, Struct } from "effect";
import { McpProtocol, McpServer } from "effect/ai";
import {
  HttpRouter,
  HttpServerError,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

import {
  BetterAuth,
  McpInsufficientScopeError,
  mcpResources,
  WorkspaceActorResolver,
} from "#auth";
import type { McpResource } from "#auth";

import { resolveAuthenticatedMcpActor } from "./mcp-auth.ts";
import {
  isMcpToolOffered,
  mcpToolRequirements,
  mcpToolsRegistrationsLayer,
} from "./mcp-tools.ts";
import { RequestedMcpResource } from "./requested-mcp-resource.ts";

const ToolCallBody = Schema.Struct({
  method: Schema.Literal("tools/call"),
  params: Schema.Struct({
    name: Schema.Literals(Struct.keys(mcpToolRequirements)),
  }),
});

const makeMcpAuthMiddleware = (mcpResource: McpResource) =>
  HttpRouter.middleware<{
    provides: WorkspaceActor | RequestedMcpResource;
  }>()(
    Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;
      const workspaceActorResolver = yield* WorkspaceActorResolver;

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

          const authGateResponse = yield* betterAuth.protectMcpRequest(
            webRequest,
            mcpResource,
            Effect.fnUntraced(function* (req, accessTokenClaims) {
              const actorResult = yield* resolveAuthenticatedMcpActor(
                accessTokenClaims,
                mcpResource
              ).pipe(
                Effect.provideService(
                  WorkspaceActorResolver,
                  workspaceActorResolver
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

              if (Option.isSome(maybeToolCall)) {
                const toolName = maybeToolCall.value.params.name;

                const { oauthScope, permissions } =
                  mcpToolRequirements[toolName];

                if (
                  isMcpToolOffered(toolName, actor, mcpResource) &&
                  permissions.some(
                    (permission) => !actorHasPermission(actor, permission)
                  )
                ) {
                  return yield* new McpInsufficientScopeError({
                    requiredScopes: [oauthScope],
                  });
                }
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
