import type { RepositoryError } from "@recount/core";
import { Context } from "effect";
import type { Effect } from "effect";

import type { Project, ProjectScope, ProjectUpdate } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";

interface ProjectRepositoryShape {
  readonly get: (params: {
    readonly scope: ProjectScope;
    readonly projectId: Project["id"];
  }) => Effect.Effect<Project, ProjectNotFoundError | RepositoryError>;
  readonly insert: (params: {
    readonly scope: ProjectScope;
    readonly project: Project;
  }) => Effect.Effect<Project, ProjectAlreadyExistsError | RepositoryError>;
  readonly update: (params: {
    readonly scope: ProjectScope;
    readonly projectId: Project["id"];
    readonly patch: typeof ProjectUpdate.Type;
  }) => Effect.Effect<Project, ProjectNotFoundError | RepositoryError>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
