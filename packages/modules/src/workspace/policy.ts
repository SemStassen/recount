import type { WorkspaceActorShape } from "@recount/kernel";

export const WorkspacePolicy = {
  canUpdateWorkspace: (actor: WorkspaceActorShape) =>
    actor.role === "owner" || actor.role === "admin",
};
