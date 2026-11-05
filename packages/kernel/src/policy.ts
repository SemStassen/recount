import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import type { WorkspaceRole } from "./primitives.ts";

/** What a Workspace Role may do. A check names a permission, never a role. */
export const WorkspacePermission = Schema.Literals([
  "manageWorkspace",
  "manageMembers",
  "manageProjects",
  "manageClients",
  "manageActivities",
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
  manageMembers: "admin",
  manageProjects: "admin",
  manageClients: "admin",
  manageActivities: "admin",
  viewRates: "admin",
  manageBilling: "admin",
  manageImports: "admin",
  manageIntegrations: "admin",
};

export const hasPermission = (
  role: WorkspaceRole,
  permission: WorkspacePermission
) => roleRank[role] >= roleRank[minimumRole[permission]];

export const requirePermission = (
  actor: WorkspaceActorShape,
  permission: WorkspacePermission
) =>
  hasPermission(actor.role, permission)
    ? Effect.void
    : Effect.fail(new AuthorizationError({ permission }));
