import { hasPermission } from "@recount/kernel";

import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-members.ts";
import { workspacePages } from "#lib/workspace-pages.ts";
import type { WorkspacePage } from "#lib/workspace-pages.ts";

import { useWorkspaceAtomSuspense } from "./workspace-atoms.ts";

/** The Workspace pages that the signed-in Member's role can open, for the sidebar and the command menu. */
export function useWorkspacePages(): ReadonlyArray<WorkspacePage> {
  const { role } = useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery);

  return workspacePages.filter(
    (page) => page.permission === null || hasPermission(role, page.permission)
  );
}
