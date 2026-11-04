import { AuthorizationError, TaggedCommand } from "@recount/kernel";

import { WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = TaggedCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  { permission: "manageWorkspace", rejects: [AuthorizationError] }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
