import {
  generateUuid,
  WorkspaceCommand,
  UserCommand,
  WorkspaceId,
  workspaceMembersWith,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { WorkspaceSlugTakenError } from "./workspace-errors.ts";
import { Workspace, WorkspacePatch } from "./workspace.ts";

export const UpdateWorkspaceCommand = WorkspaceCommand(
  "workspace/UpdateWorkspace",
  {
    patch: WorkspacePatch,
  },
  { access: workspaceMembersWith("manageWorkspace"), rejects: [] }
);

export type UpdateWorkspaceCommand = typeof UpdateWorkspaceCommand.Type;

export const CreateWorkspaceCommand = UserCommand(
  "workspace/CreateWorkspace",
  {
    workspaceId: WorkspaceId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => WorkspaceId.make(generateUuid()))
      )
    ),
    name: Workspace.fields.name,
    slug: Workspace.fields.slug,
    timeZone: Workspace.fields.timeZone,
  },
  { rejects: [WorkspaceSlugTakenError] }
);

export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;

export const workspaceSyncCommands = [UpdateWorkspaceCommand] as const;
