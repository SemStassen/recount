import { WorkspaceCommand, workspaceMembersWith } from "@recount/kernel";

import { WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = WorkspaceCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  {
    lane: "sync",
    access: workspaceMembersWith("manageWorkspace"),
    rejects: [],
  }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
