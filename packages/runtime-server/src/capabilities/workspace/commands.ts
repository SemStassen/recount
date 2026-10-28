import { Workspace, workspaceDefaults } from "@recount/domain/workspace";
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
  currency: Workspace.fields.currency.pipe(
    Schema.withConstructorDefault(Effect.succeed(workspaceDefaults.currency))
  ),
  hourlyRate: Workspace.fields.hourlyRate.pipe(
    Schema.withConstructorDefault(Effect.succeed(workspaceDefaults.hourlyRate))
  ),
});

export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;
