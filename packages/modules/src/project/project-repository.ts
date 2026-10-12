import type { RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type { ProjectNotFoundError } from "./project-errors.ts";
import type { Project } from "./project.ts";

interface ProjectRepositoryShape {
  readonly insert: (
    project: Project
  ) => Effect.Effect<Project, RepositoryError.Unexpected>;
  readonly update: (
    project: Project
  ) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
  readonly delete: (
    project: Project
  ) => Effect.Effect<void, ProjectNotFoundError | RepositoryError.Unexpected>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
