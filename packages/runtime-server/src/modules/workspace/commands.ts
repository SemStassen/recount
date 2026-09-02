import { generateUUID, WorkspaceId } from "@recount/kernel";
import { Effect } from "effect";
import * as Schema from "effect/Schema";

import { Workspace } from "./workspace.ts";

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
