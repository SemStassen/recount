import { UuidGenerator, WorkspaceId } from "@recount/kernel";
import { Workspace } from "@recount/modules/workspace";
import { Effect, Schema } from "effect";

export const CreateWorkspaceCommand = Schema.Struct({
  id: WorkspaceId.pipe(
    Schema.withConstructorDefault(
      UuidGenerator.use((ids) =>
        ids.next.pipe(Effect.map((id) => WorkspaceId.make(id)))
      )
    )
  ),
  name: Workspace.fields.name,
  slug: Workspace.fields.slug,
});

export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;
