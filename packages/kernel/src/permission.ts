import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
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
