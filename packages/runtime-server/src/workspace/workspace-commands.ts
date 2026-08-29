import { generateUUID, WorkspaceId } from "@recount/kernel";
import { Workspace } from "@recount/workspace";
import { Effect } from "effect";
import * as S from "effect/Schema";

export const CreateWorkspaceCommand = S.Struct({
  id: WorkspaceId.pipe(
    S.withConstructorDefault(
      Effect.sync(() => WorkspaceId.make(generateUUID()))
    )
  ),
  name: Workspace.fields.name,
  slug: Workspace.fields.slug,
});
export type CreateWorkspaceCommand = typeof CreateWorkspaceCommand.Type;
