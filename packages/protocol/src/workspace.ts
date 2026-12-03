import type { WorkspaceId } from "@recount/kernel";

/** Browser-to-server selection of the workspace whose access is being requested. */
export const workspaceIdHeader = "recount-workspace-id";

/** The headers of a request for one Workspace. */
export const workspaceHeaders = (workspaceId: WorkspaceId) => ({
  [workspaceIdHeader]: workspaceId,
});
