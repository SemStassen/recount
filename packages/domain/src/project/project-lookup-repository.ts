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

export class ProjectLookupRepository extends Context.Service<
  ProjectLookupRepository,
  ProjectLookupRepositoryShape
>()("@recount/domain/project/ProjectLookupRepository") {}
