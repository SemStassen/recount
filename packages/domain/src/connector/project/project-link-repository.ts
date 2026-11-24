import type { ProjectId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { ProjectLink } from "./project-link.ts";

interface ProjectLinkRepositoryShape {
  readonly findByProjectId: (
    projectId: ProjectId
  ) => Effect.Effect<Option.Option<ProjectLink>>;
  readonly findByExternalProject: (
    externalProject: Omit<ProjectLink, "projectId">
  ) => Effect.Effect<Option.Option<ProjectLink>>;
  readonly insert: (projectLink: ProjectLink) => Effect.Effect<void>;
}

export class ProjectLinkRepository extends Context.Service<
  ProjectLinkRepository,
  ProjectLinkRepositoryShape
>()("@recount/domain/connector/ProjectLinkRepository") {}
