import { Effect, Schema } from "effect";

import type { WorkspaceActorShape } from "./actors.ts";
import type { WorkspaceRole } from "./primitives.ts";

export class AuthorizationError extends Schema.TaggedError<AuthorizationError>()(
  "authorization/AuthorizationError",
  {}
) {}

/** What a Workspace Role may do. Each permission covers one area that an Admin manages. */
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
    : Effect.fail(new AuthorizationError());
