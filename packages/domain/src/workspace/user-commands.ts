import {
  generateUuid,
  UserCommand,
  WorkspaceBusyError,
  WorkspaceId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { WorkspaceSlugTakenError } from "./workspace-errors.ts";
import { Workspace } from "./workspace.ts";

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
  { rejects: [WorkspaceSlugTakenError, WorkspaceBusyError], success: Workspace }
);

export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;
