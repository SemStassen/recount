import { generateUUID, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import * as S from "effect/Schema";

import { Workspace } from "./workspace.ts";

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
