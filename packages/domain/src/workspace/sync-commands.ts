import { WorkspaceCommand, workspaceMembersWith } from "@recount/kernel";

import { Workspace, WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = WorkspaceCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("workspace:write"),
    rejects: [],
    success: Workspace,
  }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
