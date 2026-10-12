import type { RepositoryError, WorkspaceId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { WorkspaceNotFoundError } from "./workspace-errors.ts";
import type { Workspace } from "./workspace.ts";

interface WorkspaceLookupRepositoryShape {
  readonly getById: (
    id: WorkspaceId
  ) => Effect.Effect<
    Workspace,
    WorkspaceNotFoundError | RepositoryError.Unexpected
  >;
}

/** Command-side lookup for server workflows that establish their own target authority. */
export class WorkspaceLookupRepository extends Context.Service<
  WorkspaceLookupRepository,
  WorkspaceLookupRepositoryShape
>()("@recount/workspace/WorkspaceLookupRepository") {}
