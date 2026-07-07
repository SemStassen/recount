import type { RepositoryError } from "@recount/core";
import type { Effect } from "effect";
import { Context } from "effect";

import type { Project } from "./project.entity";

interface ProjectRepositoryShape {
  readonly insertMany: (
    projects: ReadonlyArray<typeof Project.entity.Type>
  ) => Effect.Effect<
    ReadonlyArray<typeof Project.entity.Type>,
    RepositoryError
  >;
}

export class ProjectRepository extends Context.Service<
  ProjectRepository,
  ProjectRepositoryShape
>()("@recount/project/ProjectRepository") {}
