import { workspaceMembersWith, TaggedCommand } from "@recount/kernel";

import { WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = TaggedCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  { access: workspaceMembersWith("manageWorkspace"), rejects: [] }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
