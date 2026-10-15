import { Schema } from "effect";

import { WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = Schema.Struct({
  patch: WorkspacePatch,
});

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;
