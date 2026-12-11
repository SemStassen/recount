import { createResourceServerChallenge } from "@better-auth/oauth-provider";
import type { OAuthConsent } from "@better-auth/oauth-provider";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import {
  oauthScopesSatisfy,
  parseOauthScopes,
  resolveOauthPermissions,
  UserId,
  WorkspaceActor,
  WorkspaceId,
} from "@recount/kernel";
import type { OauthScope, WorkspaceActorShape } from "@recount/kernel";
import { APIError } from "better-auth/api";
import {
  createDpopReplayStore,
  createInsufficientScopeError,
  DPOP_SIGNING_ALGORITHMS,
} from "better-auth/oauth2";
import { Effect, Option, Schema } from "effect";
import { McpSchema, McpServer } from "effect/ai";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";

import {
  BetterAuth,
  oauthConsentIdClaim,
  oauthWorkspaceIdClaim,
  WorkspaceActorResolver,
} from "#auth";

import { getVisibleMcpTool } from "./mcp-tool-definitions.ts";

const OauthAccessTokenClaims = Schema.Struct({
  sub: UserId,
  azp: Schema.String,
  [oauthConsentIdClaim]: Schema.String,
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

const authenticationResponse = (
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- OAuth rejects with unknown values; the vendor classifier below recognizes challenges and rethrows defects.
  error: unknown,
  resource: string,
  request: Request
) => {
  const challenge = createResourceServerChallenge(error, resource, {
    request,
    challengeScopes: ["read"],
    dpopSigningAlgorithms: DPOP_SIGNING_ALGORITHMS,
  });

  if (challenge === undefined) {
    throw error;
  }

  return HttpServerResponse.empty({
    status: challenge.statusCode,
    headers: challenge.headers,
  });
};

export const mcpAuthMiddlewareLayer = (allowedOrigins: ReadonlyArray<string>) =>
  HttpRouter.middleware<{ provides: WorkspaceActor }>()(
    Effect.gen(function* () {
      const betterAuth = yield* BetterAuth;
      const services = yield* Effect.context<WorkspaceActorResolver>();

      const { resource: resourceUrl, verifyRequest } = yield* betterAuth.use(
        async (auth) => {
          const context = await auth.$context;
          const resource = new URL("/mcp", context.baseURL).toString();
          const verifier = oauthProviderResourceClient(auth).getActions();
          const replayStore = createDpopReplayStore(context.internalAdapter);

          return {
            resource,
            verifyRequest: async (request: Request) =>
              await verifier.verifyAccessTokenRequest(request, {
                verifyOptions: {
                  issuer: context.baseURL,
                  audience: resource,
                  requiredClaims: ["azp"],
                },
                dpop: { replayStore },
              }),
          };
        }
      );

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

        const request = new Request(requestUrl, {
          method: httpServerRequest.method,
          headers: new Headers(httpServerRequest.headers),
        });

        const claims = yield* Effect.tryPromise({
          try: async () => await verifyRequest(request),
          catch: (error) => authenticationResponse(error, resourceUrl, request),
        });

        const tokenClaims = yield* Schema.decodeUnknownEffect(
          OauthAccessTokenClaims
        )(claims).pipe(
          Effect.mapError(() => HttpServerResponse.empty({ status: 403 }))
        );

        // Better Auth issues resource-bound access tokens as JWTs and does not store them, so
        // revoking an approval cannot delete them. Check the approval so revocation takes effect at once.
        const isAuthorized = yield* betterAuth.use(async (auth) => {
          const context = await auth.$context;

          const consent = await context.adapter.findOne<OAuthConsent>({
            model: "oauthConsent",
            where: [
              { field: "id", value: tokenClaims[oauthConsentIdClaim] },
              { field: "userId", value: tokenClaims.sub },
              { field: "clientId", value: tokenClaims.azp },
              {
                field: "referenceId",
                value: tokenClaims[oauthWorkspaceIdClaim],
              },
            ],
          });

          return consent !== null;
        });

        if (!isAuthorized) {
          return yield* Effect.fail(
            authenticationResponse(
              new APIError("UNAUTHORIZED", { error: "invalid_token" }),
              resourceUrl,
              request
            )
          );
        }

        const { workspaceActor, scopes } = yield* resolveAuthenticatedMcpActor(
          tokenClaims
        ).pipe(
          Effect.provide(services),
          Effect.mapError(() => HttpServerResponse.empty({ status: 403 }))
        );

        const requiredScope = requiredScopeForRequest(
          httpServerRequest.headers,
          workspaceActor
        );

        if (
          requiredScope !== undefined &&
          !oauthScopesSatisfy(scopes, requiredScope)
        ) {
          return yield* Effect.fail(
            authenticationResponse(
              createInsufficientScopeError([requiredScope]),
              resourceUrl,
              request
            )
          );
        }

        return workspaceActor;
      });

      return (httpEffect) =>
        Effect.gen(function* () {
          const httpServerRequest = yield* HttpServerRequest.HttpServerRequest;
          const { origin } = httpServerRequest.headers;

          if (origin !== undefined && !allowedOrigins.includes(origin)) {
            return HttpServerResponse.empty({ status: 403 });
          }

          return yield* authenticateMcpRequest(httpServerRequest).pipe(
            Effect.matchEffect({
              onFailure: Effect.succeed,
              onSuccess: (workspaceActor) =>
                httpEffect.pipe(
                  Effect.provideService(WorkspaceActor, workspaceActor)
                ),
            })
          );
        });
    })
  ).layer;
