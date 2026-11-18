import { Workspace } from "@recount/domain/workspace";
import { generateUuid, WorkspaceId } from "@recount/kernel";
import { Effect, Schema } from "effect";

export const CreateWorkspaceCommand = Schema.Struct({
  id: WorkspaceId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => WorkspaceId.make(generateUuid()))
    )
  ),
  name: Workspace.fields.name,
  slug: Workspace.fields.slug,
  timeZone: Workspace.fields.timeZone,
});

export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;
