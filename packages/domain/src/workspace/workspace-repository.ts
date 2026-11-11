import type { WorkspaceWriteOrder } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { Workspace } from "./workspace.ts";

interface WorkspaceRepositoryShape {
  readonly getActingWorkspace: Effect.Effect<
    Workspace,
    never,
    WorkspaceWriteOrder
  >;
  readonly update: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, never, WorkspaceWriteOrder>;
}

export class WorkspaceRepository extends Context.Service<
  WorkspaceRepository,
  WorkspaceRepositoryShape
>()("@recount/domain/workspace/WorkspaceRepository") {}
