import type { RepositoryError } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

import type { Workspace } from "./workspace.entity";

interface WorkspaceRepositoryShape {
  readonly insert: (
    workspace: typeof Workspace.create.Type
  ) => Effect.Effect<typeof Workspace.entity.Type, RepositoryError.Unexpected>;
}

export class WorkspaceRepository extends Context.Service<
  WorkspaceRepository,
  WorkspaceRepositoryShape
>()("@recount/workspace/WorkspaceRepository") {}
