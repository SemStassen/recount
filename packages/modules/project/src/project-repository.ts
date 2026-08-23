import type { RepositoryError } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors.ts";
import type { Project, ProjectScope } from "./project.ts";

interface ProjectRepositoryShape {
  readonly insert: (params: {
    readonly scope: ProjectScope;
    readonly project: Project;
  }) => Effect.Effect<
    Project,
    ProjectAlreadyExistsError | RepositoryError.Unexpected
  >;
  readonly update: (params: {
    readonly scope: ProjectScope;
    readonly project: Project;
  }) => Effect.Effect<
    Project,
    ProjectNotFoundError | RepositoryError.Unexpected
  >;
  readonly findById: (params: {
    readonly scope: ProjectScope;
    readonly projectId: Project["id"];
  }) => Effect.Effect<Option.Option<Project>, RepositoryError.Unexpected>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
