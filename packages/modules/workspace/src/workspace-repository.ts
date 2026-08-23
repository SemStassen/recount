import type { RepositoryError, UserId, WorkspaceId } from "@recount/kernel";
import type { Effect, Option } from "effect";
import { Context } from "effect";

import type { Workspace } from "./workspace.ts";

interface WorkspaceRepositoryShape {
  readonly insert: (
    workspace: Workspace
  ) => Effect.Effect<Workspace, RepositoryError.Unexpected>;
  readonly findByIdForUser: (params: {
    workspaceId: WorkspaceId;
    userId: UserId;
  }) => Effect.Effect<Option.Option<Workspace>, RepositoryError.Unexpected>;
  readonly listForUser: (
    userId: UserId
  ) => Effect.Effect<ReadonlyArray<Workspace>, RepositoryError.Unexpected>;
}

export class WorkspaceRepository extends Context.Service<
  WorkspaceRepository,
  WorkspaceRepositoryShape
>()("@recount/workspace/WorkspaceRepository") {}
