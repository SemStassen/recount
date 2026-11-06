import { membersWith, TaggedCommand } from "@recount/kernel";

import { WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = TaggedCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  { access: membersWith("manageWorkspace"), rejects: [] }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
