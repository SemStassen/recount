import type { RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceNotFoundError } from "./workspace-errors.ts";
import type { Workspace } from "./workspace.ts";

interface WorkspaceRepositoryShape {
  readonly getByWorkspaceId: Effect.Effect<
    Workspace,
    WorkspaceNotFoundError | RepositoryError.Unexpected
  >;
  readonly update: (
    workspace: Workspace
  ) => Effect.Effect<
    Workspace,
    WorkspaceNotFoundError | RepositoryError.Unexpected
  >;
}

export class WorkspaceRepository extends Context.Service<
  WorkspaceRepository,
  WorkspaceRepositoryShape
>()("@recount/workspace/WorkspaceRepository") {}
