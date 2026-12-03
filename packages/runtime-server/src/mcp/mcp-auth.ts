import {
  AuthorizationError,
  resolveOauthPermissions,
  UserId,
  WorkspaceId,
} from "@recount/kernel";
import type {
  WorkspaceAccessDeniedError,
  WorkspaceActorShape,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { oauthWorkspaceIdClaim, WorkspaceActorResolver } from "#auth";
import type { McpVerifiedClaims } from "#auth";

const McpAccessTokenClaims = Schema.Struct({
  sub: UserId,
  [oauthWorkspaceIdClaim]: WorkspaceId,
  scope: Schema.optionalKey(Schema.String),
});

export const resolveAuthenticatedMcpActor = Effect.fn(
  "McpAuth.resolveAuthenticatedMcpActor"
)(function* (
  payload: McpVerifiedClaims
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

  const resolvedActor = yield* workspaceActorResolver.resolve({
    userId: claims.sub,
    workspaceId: claims[oauthWorkspaceIdClaim],
  });

  return {
    ...resolvedActor,
    grantedPermissions: resolveOauthPermissions(claims.scope ?? ""),
  };
});
