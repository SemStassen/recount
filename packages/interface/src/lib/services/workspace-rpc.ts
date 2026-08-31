import type { WorkspaceId } from "@recount/kernel";
import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";

export const workspaceRpc = (workspaceId: WorkspaceId) => ({
  headers: {
    [WORKSPACE_ID_HEADER]: workspaceId,
  },
  reactivityKeys: (keys: ReadonlyArray<string>) => [
    `workspace:${workspaceId}:${keys.join(":")}`,
  ],
});
