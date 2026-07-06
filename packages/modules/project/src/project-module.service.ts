import type { RepositoryError, WorkspaceId } from "@recount/core";
import type { Effect } from "effect";
import { Context } from "effect";

import type { Project } from "./project.entity";

interface ProjectModuleShape {
  readonly createMany: (params: {
    workspaceId: WorkspaceId;
    data: ReadonlyArray<typeof Project.create.Type>;
  }) => Effect.Effect<
    ReadonlyArray<typeof Project.entity.Type>,
    RepositoryError
  >;
}

export class ProjectModule extends Context.Service<
  ProjectModule,
  ProjectModuleShape
>()("@recount/project/ProjectModule") {}
