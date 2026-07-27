import type { RepositoryError } from "@recount/core";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { Project } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";

interface ProjectRepositoryShape {
  readonly findById: (params: {
    readonly scope: Project.Scope;
    readonly projectId: Project.Type["id"];
  }) => Effect.Effect<Option.Option<Project.Type>, RepositoryError>;
  readonly insert: (params: {
    readonly scope: Project.Scope;
    readonly project: Project.Type;
  }) => Effect.Effect<
    Project.Type,
    ProjectAlreadyExistsError | RepositoryError
  >;
  readonly update: (params: {
    readonly scope: Project.Scope;
    readonly project: Project.Type;
  }) => Effect.Effect<Project.Type, ProjectNotFoundError | RepositoryError>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
