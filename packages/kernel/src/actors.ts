import { Context } from "effect";

import type {
  SessionId,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "./ids.ts";
import { permissionsOfOauthScopes } from "./oauth-scope.ts";
import type { OauthScope } from "./oauth-scope.ts";
import { hasPermission, WorkspacePermission } from "./permission.ts";
import type { EmailAddress, WorkspaceRole } from "./primitives.ts";

interface UserActorShape {
  readonly sessionId: SessionId;
  readonly userId: UserId;
  readonly fullName: string;
  readonly email: EmailAddress;
  readonly emailVerified: boolean;
}

export class UserActor extends Context.Service<UserActor, UserActorShape>()(
  "@recount/kernel/UserActor"
) {}

export interface WorkspaceActorShape {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
  /** Absent when no OAuth grant narrows the session, as in the first-party apps. */
  readonly grantedOauthScopes?: ReadonlyArray<OauthScope>;
  /** The OAuth client that acts for the member. Absent in the first-party apps. */
  readonly oauthClientId?: string;
  readonly permissions: ReadonlySet<WorkspacePermission>;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}

export const makeWorkspaceActor = (
  facts: Omit<WorkspaceActorShape, "permissions">
): WorkspaceActorShape => {
  const rolePermissions = WorkspacePermission.literals.filter((permission) =>
    hasPermission(facts.role, permission)
  );

  if (facts.grantedOauthScopes === undefined) {
    return { ...facts, permissions: new Set(rolePermissions) };
  }

  const scopePermissions = permissionsOfOauthScopes(facts.grantedOauthScopes);

  return {
    ...facts,
    permissions: new Set(
      rolePermissions.filter((permission) => scopePermissions.has(permission))
    ),
  };
};
