import { TaggedCommand } from "@recount/kernel";

import { WorkspaceNotFoundError } from "./workspace-errors.ts";
import { WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = TaggedCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  { rejects: [WorkspaceNotFoundError] }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
