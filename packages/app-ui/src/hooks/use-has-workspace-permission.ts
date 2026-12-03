import { hasPermission } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";

import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";

/** Returns a predicate checking whether the signed-in Workspace Member's role grants a permission. The server checks it again. */
export function useHasWorkspacePermission() {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  return (permission: WorkspacePermission) => hasPermission(role, permission);
}
