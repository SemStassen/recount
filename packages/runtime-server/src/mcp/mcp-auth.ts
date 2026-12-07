import {
  AuthorizationError,
  parseOauthScopes,
  permissionsOfOauthScopes,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import type {
  OauthScope,
  WorkspaceAccessDeniedError,
  WorkspaceActorShape,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { oauthWorkspaceIdClaim, WorkspaceActorResolver } from "#auth";
import type { McpResource, McpVerifiedClaims } from "#auth";

const McpAccessTokenClaims = Schema.Struct({
  sub: UserId,
  [oauthWorkspaceIdClaim]: WorkspaceId,
  scope: Schema.optionalKey(Schema.String),
  client_id: Schema.NonEmptyString,
});

/** The scopes of the resource that the grant covers, so a `write` grant covers `read`. */
const capOauthScopes = (
  grantedOauthScopes: ReadonlyArray<OauthScope>,
  mcpResource: McpResource
) => {
  const grantedPermissions = permissionsOfOauthScopes(grantedOauthScopes);

  return mcpResource.oauthScopes.filter((scope) =>
    [...permissionsOfOauthScopes([scope])].every((permission) =>
      grantedPermissions.has(permission)
    )
  );
};

export const resolveAuthenticatedMcpActor = Effect.fn(
  "McpAuth.resolveAuthenticatedMcpActor"
)(function* (
  payload: McpVerifiedClaims,
  mcpResource: McpResource
): Effect.fn.Return<
  WorkspaceActorShape,
  AuthorizationError | WorkspaceAccessDeniedError,
  WorkspaceActorResolver
> {
  const workspaceActorResolver = yield* WorkspaceActorResolver;

  const claims = yield* Schema.decodeUnknownEffect(McpAccessTokenClaims)(
    payload
  ).pipe(
    // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire AuthorizationError intentionally omits JWT claim parse internals.
    Effect.mapError(() => new AuthorizationError())
  );

  return yield* workspaceActorResolver.resolve({
    userId: claims.sub,
    workspaceId: claims[oauthWorkspaceIdClaim],
    grantedOauthScopes: capOauthScopes(
      parseOauthScopes(claims.scope ?? ""),
      mcpResource
    ),
    oauthClientId: claims.client_id,
  });
});
