import {
  AuthorizationError,
  hasPermission,
  parseOauthScopes,
  permissionsOfOauthScopes,
  requiredOauthScope,
  TooManyRequestsError,
  UserId,
  WorkspaceActor,
  WorkspaceActorAuthorization,
  WorkspaceId,
} from "@recount/kernel";
import type {
  OauthScope,
  WorkspaceAccessDeniedError,
  WorkspaceActorShape,
  WorkspacePermission,
} from "@recount/kernel";
import { Effect, Option, Schema } from "effect";

import { oauthWorkspaceIdClaim, WorkspaceMemberResolver } from "#auth";
import type { McpResource, McpVerifiedClaims } from "#auth";
import { McpCallRateLimit } from "#rate-limits/mcp-call-rate-limit";

import {
  insufficientScopeToolError,
  toMcpToolError,
} from "./mcp-tool-errors.ts";

/** RFC 9068 requires the `client_id` claim in a JWT access token: https://datatracker.ietf.org/doc/html/rfc9068#section-2.2 */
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
  WorkspaceMemberResolver
> {
  const workspaceMemberResolver = yield* WorkspaceMemberResolver;

  const claims = yield* Schema.decodeUnknownEffect(McpAccessTokenClaims)(
    payload
  ).pipe(
    // oxlint-disable-next-line anti-slop-effect/require-cause-when-narrowing -- Wire AuthorizationError intentionally omits JWT claim parse internals.
    Effect.mapError(() => new AuthorizationError())
  );

  const workspaceMember = yield* workspaceMemberResolver.resolve({
    userId: claims.sub,
    workspaceId: claims[oauthWorkspaceIdClaim],
  });

  return {
    ...workspaceMember,
    authorization: WorkspaceActorAuthorization.cases.OauthGrant.make({
      scopes: capOauthScopes(parseOauthScopes(claims.scope ?? ""), mcpResource),
      clientId: claims.client_id,
    }),
    surface: "mcp",
  };
});

export const oauthScopeOf = (permissions: ReadonlyArray<WorkspacePermission>) =>
  Option.getOrThrowWith(
    requiredOauthScope(permissions),
    () => new Error(`No OAuth scope grants ${permissions.join(", ")}`)
  );

/**
 * An MCP Operation is offered when the live Workspace Role and the resource allow its
 * permissions. The grant does not hide it, so a grant that lacks the scope gets a step-up instead
 * of not found.
 */
export const isOffered = (
  permissions: ReadonlyArray<WorkspacePermission>,
  actor: WorkspaceActorShape,
  mcpResource: McpResource
) => {
  const resourcePermissions = permissionsOfOauthScopes(mcpResource.oauthScopes);

  return permissions.every(
    (permission) =>
      hasPermission(actor.role, permission) &&
      resourcePermissions.has(permission)
  );
};

export const hasOauthScope = (
  actor: WorkspaceActorShape,
  oauthScope: OauthScope
) =>
  WorkspaceActorAuthorization.match(actor.authorization, {
    Session: () => false,
    OauthGrant: ({ scopes }) => scopes.includes(oauthScope),
  });

export const checkMcpCall = Effect.fn("McpAuth.checkMcpCall")(function* (
  oauthScope: OauthScope
) {
  const workspaceActor = yield* WorkspaceActor;
  const mcpCallRateLimit = yield* McpCallRateLimit;

  if (!hasOauthScope(workspaceActor, oauthScope)) {
    return yield* Effect.fail(insufficientScopeToolError(oauthScope));
  }

  const isAllowed = yield* mcpCallRateLimit.allows(
    workspaceActor.workspaceMemberId
  );

  return yield* isAllowed
    ? Effect.void
    : Effect.fail(toMcpToolError(new TooManyRequestsError()));
});
