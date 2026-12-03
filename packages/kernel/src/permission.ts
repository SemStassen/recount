import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { WorkspaceId } from "./ids.ts";
import type { WorkspaceRole } from "./primitives.ts";

/**
 * Canonical area:action permissions shared by human Workspace Roles and attenuated
 * external grants. A check names a permission, never a role.
 */
export const WorkspacePermission = Schema.Literals([
  "catalog:read",
  "clients:write",
  "projects:write",
  "activities:write",
  "timeEntries:readOwn",
  "timeEntries:writeOwn",
  "timeEntries:readAll",
  "timeEntries:writeAll",
  "economics:read",
  "spend:write",
  "budgets:write",
  "billing:write",
  "workspace:write",
  "members:write",
  "imports:write",
  "integrations:write",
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
  "catalog:read": "member",
  "clients:write": "admin",
  "projects:write": "admin",
  "activities:write": "admin",
  "timeEntries:readOwn": "member",
  "timeEntries:writeOwn": "member",
  "timeEntries:readAll": "admin",
  "timeEntries:writeAll": "admin",
  "economics:read": "admin",
  "spend:write": "admin",
  "budgets:write": "admin",
  "billing:write": "admin",
  "workspace:write": "admin",
  "members:write": "admin",
  "imports:write": "admin",
  "integrations:write": "admin",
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
