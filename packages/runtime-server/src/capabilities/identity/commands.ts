import { WorkspaceId } from "@recount/kernel";
import { Schema } from "effect";

export const SetLastActiveWorkspaceCommand = Schema.Struct({
  workspaceId: WorkspaceId,
});

export type SetLastActiveWorkspaceCommand =
  typeof SetLastActiveWorkspaceCommand.Type;
