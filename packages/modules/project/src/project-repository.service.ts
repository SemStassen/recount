import type { RepositoryError, WorkspaceId } from "@recount/core";
import type { Effect } from "effect";
import { Context } from "effect";

import type { Project } from "./project.entity";

interface ProjectRepositoryShape {
  readonly insertMany: (params: {
    workspaceId: WorkspaceId;
    projects: ReadonlyArray<typeof Project.create.Type>;
  }) => Effect.Effect<
    ReadonlyArray<typeof Project.entity.Type>,
    RepositoryError
  >;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
