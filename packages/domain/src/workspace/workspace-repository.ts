import { Context } from "effect";
import type { Effect } from "effect";

import type { Workspace } from "./workspace.ts";

interface WorkspaceRepositoryShape {
  readonly getByWorkspaceId: Effect.Effect<Workspace>;
  readonly update: (workspace: Workspace) => Effect.Effect<Workspace>;
}

export class WorkspaceRepository extends Context.Service<
  WorkspaceRepository,
  WorkspaceRepositoryShape
>()("@recount/workspace/WorkspaceRepository") {}
