import { generateUUID, WorkspaceId } from "@recount/kernel";
import { Workspace } from "@recount/modules/workspace";
import { Effect, Schema } from "effect";

export const CreateWorkspaceCommand = Schema.Struct({
  id: WorkspaceId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => WorkspaceId.make(generateUUID()))
    )
  ),
  name: Workspace.fields.name,
  slug: Workspace.fields.slug,
});

export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;
