import { WorkspaceId } from "@recount/core";
import type { RepositoryError } from "@recount/core";
import { Context, Schema } from "effect";
import type { Effect } from "effect";

import type { Project } from "./project";
import type {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
} from "./project-errors";

export const ProjectScope = Schema.Struct({ workspaceId: WorkspaceId });
export type ProjectScope = typeof ProjectScope.Type;

interface ProjectRepositoryShape {
  readonly get: (params: {
    readonly scope: ProjectScope;
    readonly projectId: Project["id"];
  }) => Effect.Effect<Project, ProjectNotFoundError | RepositoryError>;
  readonly insert: (params: {
    readonly project: Project;
  }) => Effect.Effect<Project, ProjectAlreadyExistsError | RepositoryError>;
  readonly update: (params: {
    readonly scope: ProjectScope;
    readonly projectId: Project["id"];
    readonly patch: typeof Project.patch.Type;
  }) => Effect.Effect<Project, ProjectNotFoundError | RepositoryError>;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
