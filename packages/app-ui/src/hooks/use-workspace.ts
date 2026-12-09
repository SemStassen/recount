import type { WorkspaceView } from "@recount/protocol/rpc/workspace";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getWorkspaceQuery } from "#atoms/workspace.ts";

export function useWorkspace(): WorkspaceView {
  return useWorkspaceQuerySuspense(getWorkspaceQuery);
}
