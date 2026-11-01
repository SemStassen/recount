import type { ProjectId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ProjectNotFoundError } from "./project-errors.ts";
import type { Project } from "./project.ts";

interface ProjectLookupRepositoryShape {
  readonly getById: (
    id: ProjectId
  ) => Effect.Effect<Project, ProjectNotFoundError>;
}

/**
 * Workspace-scoped reads for reference checks in commands. It cannot write.
 * Call it inside Transaction.run. It takes no lock: see docs/architecture.md.
 */
export class ProjectLookupRepository extends Context.Service<
  ProjectLookupRepository,
  ProjectLookupRepositoryShape
>()("@recount/domain/project/ProjectLookupRepository") {}
