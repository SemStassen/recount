import type { ProjectId, RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ProjectNotFoundError } from "./project-errors.ts";
import type { Project } from "./project.ts";

interface ProjectLookupRepositoryShape {
  readonly getById: (
    id: ProjectId
  ) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
}

/**
 * Workspace-scoped facts for command-side reference checks, without write access.
 * Call inside Transaction.run. A found entity must remain protected from
 * concurrent modification or deletion until the outer transaction completes.
 */
export class ProjectLookupRepository extends Context.Service<
  ProjectLookupRepository,
  ProjectLookupRepositoryShape
>()("@recount/project/ProjectLookupRepository") {}
