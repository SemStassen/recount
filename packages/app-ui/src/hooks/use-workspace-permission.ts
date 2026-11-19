import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";

import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";

/** Whether the signed-in Workspace Member's role grants the permission. The server checks it again. */
export function useWorkspacePermission(permission: WorkspacePermission) {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  return hasPermission(role, permission);
}
