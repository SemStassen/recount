import type { RepositoryError, WorkspaceId } from "@recount/core";
import { Context } from "effect";
import type { Effect } from "effect";

import type { Project } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";

interface ProjectRepositoryShape {
  readonly get: (params: {
    readonly workspaceId: WorkspaceId;
    readonly projectId: Project["id"];
  }) => Effect.Effect<Project, ProjectNotFoundError | RepositoryError>;
  readonly insert: (params: {
    readonly workspaceId: WorkspaceId;
    readonly project: Project;
  }) => Effect.Effect<Project, ProjectAlreadyExistsError | RepositoryError>;
  readonly update: (params: {
    readonly workspaceId: WorkspaceId;
    readonly projectId: Project["id"];
    readonly patch: typeof Project.patch.Type;
  }) => Effect.Effect<Project, ProjectNotFoundError | RepositoryError>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
