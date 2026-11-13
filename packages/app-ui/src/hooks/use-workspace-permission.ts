import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";

import { getActingWorkspaceMemberQuery } from "#atoms/workspace-members.ts";

import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

/** Whether the signed-in Workspace Member's role grants the permission. The server checks it again. */
export function useWorkspacePermission(permission: WorkspacePermission) {
  const { role } = useWorkspaceAtomSuspense(getActingWorkspaceMemberQuery);

  return hasPermission(role, permission);
}
