import type { ProjectId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

import type {
  ProjectInUseError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import type { Project } from "./project.ts";

interface ProjectRepositoryShape {
  readonly getById: (
    id: ProjectId
  ) => Effect.Effect<Project, ProjectNotFoundError>;
  readonly insert: (project: Project) => Effect.Effect<Project>;
  readonly update: (project: Project) => Effect.Effect<Project>;
  readonly delete: (project: Project) => Effect.Effect<void, ProjectInUseError>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/domain/project/ProjectRepository") {}
