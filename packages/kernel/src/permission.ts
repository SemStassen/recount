import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import { WorkspaceId } from "./ids.ts";
import type { WorkspaceRole } from "./primitives.ts";

/** What a Workspace Role may do. A check names a permission, never a role. */
export const WorkspacePermission = Schema.Literals([
  "manageWorkspace",
  "manageWorkspaceMembers",
  "manageProjects",
  "manageClients",
  "manageActivities",
  "manageTimeEntries",
  "viewRates",
  "manageBilling",
  "manageImports",
  "manageIntegrations",
]);

export type WorkspacePermission = typeof WorkspacePermission.Type;

export class WorkspaceAccessDeniedError extends Schema.TaggedError<WorkspaceAccessDeniedError>()(
  "auth/WorkspaceAccessDeniedError",
  { workspaceId: WorkspaceId }
) {}

/** `permission` names what the role lacks; it is absent when a rule about one record refused. */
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
  manageWorkspace: "admin",
  manageWorkspaceMembers: "admin",
  manageProjects: "admin",
  manageClients: "admin",
  manageActivities: "admin",
  manageTimeEntries: "admin",
  viewRates: "admin",
  manageBilling: "admin",
  manageImports: "admin",
  manageIntegrations: "admin",
};

export const hasRoleAtLeast = (role: WorkspaceRole, other: WorkspaceRole) =>
  roleRank[role] >= roleRank[other];

export const hasPermission = (
  role: WorkspaceRole,
  permission: WorkspacePermission
) => hasRoleAtLeast(role, minimumRole[permission]);

export const requirePermission = (
  actor: WorkspaceActorShape,
  permission: WorkspacePermission
) =>
  hasPermission(actor.role, permission)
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

export const mayRunCommand = (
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
