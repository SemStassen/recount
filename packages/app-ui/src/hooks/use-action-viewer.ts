import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import type { ActionViewer } from "#lib/action.ts";

import { useWorkspaceAtomSuspense } from "./use-workspace-atom.ts";
import { useWorkspace } from "./use-workspace.ts";

export function useActionViewer(): ActionViewer {
  return {
    self: useWorkspaceAtomSuspense(getSelfWorkspaceMemberQuery),
    workspace: useWorkspace(),
  };
}
