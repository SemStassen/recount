import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { WorkspaceId } from "./ids.ts";
import type { WorkspaceRole } from "./primitives.ts";

/**
 * Canonical `<capability>:<action>` permissions shared by human Workspace Roles and
 * attenuated external grants. Every prefix matches a domain capability folder.
 */
export const WorkspacePermission = Schema.Literals([
  "activity:read",
  "activity:write",
  "billing:read",
  "billing:write",
  "budget:read",
  "budget:write",
  "client:read",
  "client:write",
  "import:read",
  "import:write",
  "integration:read",
  "integration:write",
  "project:read",
  "project:write",
  "spend:read",
  "spend:write",
  "time-entry:read-own",
  "time-entry:write-own",
  "time-entry:read-all",
  "time-entry:write-all",
  "workspace:write",
  "workspace-member:read",
  "workspace-member:write",
]);

export type WorkspacePermission = typeof WorkspacePermission.Type;

export class WorkspaceAccessDeniedError extends Schema.TaggedError<WorkspaceAccessDeniedError>()(
  "auth/WorkspaceAccessDeniedError",
  { workspaceId: WorkspaceId }
) {}

/** `permission` names what the actor lacks; it is absent when a rule about one record refused. */
export class AuthorizationError extends Schema.TaggedError<AuthorizationError>()(
  "authorization/AuthorizationError",
  { permission: Schema.optionalKey(WorkspacePermission) }
) {}

const roleRank: Record<WorkspaceRole, number> = {
  member: 0,
  admin: 1,
  owner: 2,
};

const minimumRole: Record<WorkspacePermission, WorkspaceRole> = {
  "activity:read": "member",
  "activity:write": "admin",
  "billing:read": "admin",
  "billing:write": "admin",
  "budget:read": "admin",
  "budget:write": "admin",
  "client:read": "member",
  "client:write": "admin",
  "import:read": "admin",
  "import:write": "admin",
  "integration:read": "admin",
  "integration:write": "admin",
  "project:read": "member",
  "project:write": "admin",
  "spend:read": "admin",
  "spend:write": "admin",
  "time-entry:read-own": "member",
  "time-entry:write-own": "member",
  "time-entry:read-all": "admin",
  "time-entry:write-all": "admin",
  "workspace:write": "admin",
  "workspace-member:read": "member",
  "workspace-member:write": "admin",
};

export const hasRoleAtLeast = (role: WorkspaceRole, other: WorkspaceRole) =>
  roleRank[role] >= roleRank[other];

export const hasPermission = (
  role: WorkspaceRole,
  permission: WorkspacePermission
) => hasRoleAtLeast(role, minimumRole[permission]);

export const actorHasPermission = (
  actor: Pick<WorkspaceActorShape, "role" | "grantedPermissions">,
  permission: WorkspacePermission
) =>
  hasPermission(actor.role, permission) &&
  (actor.grantedPermissions === undefined ||
    actor.grantedPermissions.has(permission));

export const requirePermission = (
  actor: WorkspaceActorShape,
  permission: WorkspacePermission
) =>
  actorHasPermission(actor, permission)
    ? Effect.void
    : Effect.fail(new AuthorizationError({ permission }));

/**
 * Who may run a Command. `rejects` lists the refusals `authorize` can produce, so a Command's
 * rejections follow from its access without a rule that the types cannot check.
 */
export interface CommandAccess<
  Permissions extends ReadonlyArray<WorkspacePermission>,
  Rejects extends ReadonlyArray<Schema.Top>,
> {
  readonly permissions: Permissions;
  readonly rejects: Rejects;
  readonly authorize: (
    actor: WorkspaceActorShape
  ) => Effect.Effect<void, Rejects[number]["Type"]>;
}

/** Every Workspace Member may run the Command, so authorization never refuses it. */
export const anyWorkspaceMember: CommandAccess<readonly [], readonly []> = {
  permissions: [],
  rejects: [],
  authorize: () => Effect.void,
};

export const workspaceMembersWith = <
  const Permissions extends readonly [
    WorkspacePermission,
    ...Array<WorkspacePermission>,
  ],
>(
  ...permissions: Permissions
): CommandAccess<Permissions, readonly [typeof AuthorizationError]> => ({
  permissions,
  rejects: [AuthorizationError],
  authorize: (actor) =>
    Effect.forEach(
      permissions,
      (permission) => requirePermission(actor, permission),
      { concurrency: 1, discard: true }
    ),
});

export const canRunCommand = (
  role: WorkspaceRole,
  command: {
    readonly access: {
      readonly permissions: ReadonlyArray<WorkspacePermission>;
    };
  }
) =>
  command.access.permissions.every((permission) =>
    hasPermission(role, permission)
  );
